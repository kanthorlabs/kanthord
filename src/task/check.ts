import { resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import type { Failure } from "../error.ts";
import { listInlineCommentLine } from "../frontmatter.ts";
import { bindingSchema } from "../project/binding.ts";
import { load } from "../store/load.ts";
import { notFound } from "../store/store.ts";
import {
	readDraft,
	readStored,
	recordSchema,
	renderRecord,
	type TaskDraft,
	type TaskRecord,
	taskDraftSchema,
} from "./record.ts";
import {
	refuseBinding,
	refuseComment,
	refuseFile,
	refuseUnmatched,
} from "./refusal.ts";
import type { Target } from "./verify.ts";

const pathSchema = z.string().min(1);

const branchSchema = z.string().min(1);

const contentSchema = recordSchema.omit({ id: true, project_id: true });

const resolutionSchema = z.strictObject({
	bindings: bindingSchema,
	path: pathSchema,
});

type Resolution = z.infer<typeof resolutionSchema>;

const comparedList = [
	"version",
	"name",
	"kind",
	"labels",
	"dependencies",
	"bindings",
	"limits_time",
	"limits_retry",
	"coding",
	"verification",
	"title",
	"requirement",
	"criterion",
] as const;

export type Given = {
	path: string;
	name: string | undefined;
	draft: TaskDraft | undefined;
	failureList: Failure[];
};

export type Resolved = { failureList: Failure[]; target: Target | undefined };

export type Rendered = { record: TaskRecord; text: string };

export type Planned = {
	failureList: Failure[];
	rendered: Rendered | undefined;
};

export const readGiven = async (file: string): Promise<Given> => {
	const checkedFile = z.parse(pathSchema, file);
	const path = resolve(checkedFile);
	const text = await load(path).catch(() => notFound);
	const read = text === notFound ? undefined : readDraft(text);
	if (read === undefined) {
		const failureList = [refuseFile(path, undefined).failure];
		return { path, name: undefined, draft: undefined, failureList };
	}
	const refusalList = [
		...read.propertyList.map((property) => refuseFile(path, property)),
		...read.unmatchedList.map((key) => refuseUnmatched(path, key)),
		...listInlineCommentLine(text).map((line) => refuseComment(path, line)),
	];
	const failureList = refusalList.map(({ failure }) => failure);
	return { path, name: read.name, draft: read.record, failureList };
};

export const resolveTarget = (draft: TaskDraft, branch: string) => {
	const checkedDraft = z.parse(taskDraftSchema, draft);
	const checkedBranch = z.parse(branchSchema, branch);
	const { repository, llm } = checkedDraft.bindings;
	const ref_target = repository.ref_target ?? checkedBranch;
	const bindings = {
		repository: { name: repository.name, ref_target },
		llm,
	};
	return { ...checkedDraft, bindings };
};

export const findChanged = (
	record: TaskRecord,
	given: Omit<TaskRecord, "id" | "project_id">,
) => {
	const checkedRecord = z.parse(recordSchema, record);
	const checkedGiven = z.parse(contentSchema.loose(), given);
	return comparedList.find(
		(property) =>
			!isDeepStrictEqual(checkedRecord[property], checkedGiven[property]),
	);
};

export const resolveBinding = (
	draft: TaskDraft,
	resolution: Resolution,
): Resolved => {
	const checkedDraft = z.parse(taskDraftSchema, draft);
	const checkedResolution = z.parse(resolutionSchema, resolution);
	const { repository, llm } = checkedDraft.bindings;
	const { bindings, path } = checkedResolution;
	const bound = bindings.repository.find(
		({ name }) => name === repository.name,
	);
	const hasModel = bindings.llm.some(({ name }) => name === llm.name);
	const unknownList = [
		...(bound
			? []
			: [{ kind: "repository", binding: repository.name } as const]),
		...(hasModel ? [] : [{ kind: "llm", binding: llm.name } as const]),
	];
	const failureList = unknownList.map(
		(unknown) => refuseBinding(path, unknown).failure,
	);
	const target = bound && {
		repository: bound.repository,
		branch: repository.ref_target ?? bound.ref_base,
	};
	return { failureList, target };
};

export const renderChecked = (path: string, record: TaskRecord): Planned => {
	const checkedPath = z.parse(pathSchema, path);
	const checkedRecord = z.parse(recordSchema, record);
	const text = renderRecord(checkedRecord);
	const stored = readStored(text);
	if (!("record" in stored)) {
		const { failure } = refuseFile(checkedPath, stored.property);
		return { failureList: [failure], rendered: undefined };
	}
	const changed = findChanged(stored.record, checkedRecord);
	if (changed !== undefined) {
		const { failure } = refuseFile(checkedPath, changed);
		return { failureList: [failure], rendered: undefined };
	}
	return { failureList: [], rendered: { record: stored.record, text } };
};
