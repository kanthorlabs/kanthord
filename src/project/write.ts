import { z } from "zod";
import { refuseConnection } from "../connection.ts";
import type { Failure, Refusal } from "../error.ts";
import { keySchema } from "../key.ts";
import { branchNameSchema } from "../repository/branch.ts";
import { repositoryNameSchema } from "../repository/record.ts";
import { open } from "../store/open.ts";
import { notFound, type Store } from "../store/store.ts";
import { commandSchema, modelSchema } from "./binding.ts";
import {
	type ProjectState,
	projectIdSchema,
	readState,
	stateSchema,
} from "./record.ts";
import { refuseFile } from "./refusal.ts";

const urlSchema = z.string().min(1);

const roundLimit = 10;

const repositoryChangeSchema = z.strictObject({
	binding: keySchema,
	repository: repositoryNameSchema,
	refBase: branchNameSchema.optional(),
	setup: z.array(commandSchema).optional(),
	regression: z.record(keySchema, commandSchema).optional(),
});

const modelChangeSchema = z.strictObject({
	binding: keySchema,
	model: modelSchema,
});

const statusChangeSchema = z.strictObject({
	status: stateSchema.shape.status,
});

const requestSchema = z.strictObject({
	id: projectIdSchema,
	change: z.union([
		repositoryChangeSchema,
		modelChangeSchema,
		statusChangeSchema,
	]),
});

type Request = z.infer<typeof requestSchema>;

type Change = Request["change"];

type RepositoryChange = z.infer<typeof repositoryChangeSchema>;

type ModelChange = z.infer<typeof modelChangeSchema>;

type Bindings = ProjectState["bindings"];

type Written = { state: ProjectState };

type Versioned = { version: string };

type Round = Written & Versioned;

const refuse = (failure: Failure): Refusal => ({ failure });

const refuseImmutable = (binding: string) =>
	refuse({
		code: "error.project.binding.immutable",
		message: "The repository of a binding never changes.",
		detail: { binding },
	});

const refuseNewWithoutBranch = () =>
	refuse({
		code: "error.cli.option.missing",
		message: "Option --ref-base is missing. A new binding needs it.",
		detail: { option: "--ref-base" },
	});

const refuseLocked = (file: string) =>
	refuse({
		code: "error.store.project.locked",
		message: "The file is locked.",
		detail: { file },
	});

const refuseConflict = (file: string) =>
	refuse({
		code: "error.store.project.conflict",
		message: "Other commands changed the file each time.",
		detail: { file },
	});

const changeRepository = (
	bindings: Bindings,
	change: RepositoryChange,
): Bindings | Refusal => {
	const { binding: name, repository, refBase, setup, regression } = change;
	const index = bindings.repository.findIndex((entry) => entry.name === name);
	const stored = bindings.repository[index];
	if (stored !== undefined && stored.repository !== repository) {
		return refuseImmutable(name);
	}
	const ref_base = refBase ?? stored?.ref_base;
	if (ref_base === undefined) return refuseNewWithoutBranch();
	const bound = {
		name,
		repository,
		ref_base,
		setup: setup ?? stored?.setup ?? [],
		regression: regression ?? stored?.regression ?? {},
	};
	const boundList =
		stored === undefined
			? [...bindings.repository, bound]
			: bindings.repository.with(index, bound);
	return { ...bindings, repository: boundList };
};

const changeModel = (bindings: Bindings, change: ModelChange): Bindings => {
	const { binding: name, model } = change;
	const index = bindings.llm.findIndex((entry) => entry.name === name);
	const bound = { name, model };
	const boundList =
		index === -1 ? [...bindings.llm, bound] : bindings.llm.with(index, bound);
	return { ...bindings, llm: boundList };
};

const changeProperty = (
	bindings: Bindings,
	change: Change,
): Partial<ProjectState> | Refusal => {
	if ("status" in change) return { status: change.status };
	if ("model" in change) return { bindings: changeModel(bindings, change) };
	const next = changeRepository(bindings, change);
	return "failure" in next ? next : { bindings: next };
};

const locateState = (id: string) =>
	({ kind: "project", key: id, file: "state" }) as const;

const readRound = async (
	store: Store,
	{ id, change }: Request,
): Promise<Round | Written | Refusal> => {
	const stateFile = locateState(id);
	const found = await store.get(stateFile);
	if (found === notFound) {
		return refuseFile(store.locate(stateFile), undefined);
	}
	const read = readState(found.text);
	if (!("state" in read)) {
		return refuseFile(store.locate(stateFile), read.property);
	}
	const isHeld = "status" in change && change.status === read.state.status;
	if (isHeld) return { state: read.state };
	const property = changeProperty(read.state.bindings, change);
	if ("failure" in property) return property;
	const state = stateSchema.parse({
		...read.state,
		...property,
		updated_at: Date.now(),
	});
	return { state, version: found.version };
};

const writeRound = async (
	store: Store,
	request: Request,
): Promise<Written | Refusal> => {
	const stateFile = locateState(request.id);
	for (let round = 0; round < roundLimit; round += 1) {
		const next = await readRound(store, request);
		if (!("version" in next)) return next;
		const text = `${JSON.stringify(next.state, null, 2)}\n`;
		const ifVersion = next.version;
		const result = await store.upsert(stateFile, text, { ifVersion });
		if (result === "locked") return refuseLocked(store.locate(stateFile));
		if (result === "written") return { state: next.state };
	}
	return refuseConflict(store.locate(stateFile));
};

export const checkState = async (
	url: string,
	request: Request,
): Promise<Refusal | undefined> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedRequest = z.parse(requestSchema, request);
	const store = open(checkedUrl);
	const read = await readRound(store, checkedRequest).catch(() =>
		refuseConnection(checkedUrl),
	);
	return "failure" in read ? read : undefined;
};

export const writeState = async (
	url: string,
	request: Request,
): Promise<Written | Refusal> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedRequest = z.parse(requestSchema, request);
	return writeRound(open(checkedUrl), checkedRequest).catch(() =>
		refuseConnection(checkedUrl),
	);
};
