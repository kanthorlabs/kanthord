import { z } from "zod";
import { refuseConnection } from "../connection.ts";
import type { Failure, Refusal } from "../error.ts";
import { findBranch } from "../git/reach.ts";
import { keySchema } from "../key.ts";
import { branchNameSchema } from "../repository/branch.ts";
import { getRepository } from "../repository/get.ts";
import { repositoryNameSchema } from "../repository/record.ts";
import { refuseUnreachable } from "../repository/refusal.ts";
import { open } from "../store/open.ts";
import { notFound, type RecordFile, type Store } from "../store/store.ts";
import { commandSchema, regressionListSchema } from "./binding.ts";
import { getProject } from "./get.ts";
import {
	type ProjectEntry,
	type ProjectState,
	projectArgumentSchema,
	readState,
	stateSchema,
} from "./record.ts";
import { refuseFile } from "./refusal.ts";

const urlSchema = z.string().min(1);

const roundLimit = 10;

const requestSchema = z.strictObject({
	project: projectArgumentSchema,
	binding: keySchema,
	repository: repositoryNameSchema,
	refBase: branchNameSchema.optional(),
	setup: z.array(commandSchema).optional(),
	regression: regressionListSchema.optional(),
});

type Request = {
	project: string;
	binding: string;
	repository: string;
	refBase: string | undefined;
	setup: string[] | undefined;
	regression: string[] | undefined;
};

type BindParams = z.infer<typeof requestSchema>;

type Remote = { name: string; address: string };

type Round = { state: ProjectState; version: string };

type Written = { state: ProjectState };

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

const refuseBranch = (repository: string, branch: string) =>
	refuse({
		code: "error.repository.branch.unknown",
		message: "The repository has no such branch.",
		detail: { repository, branch },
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

const readRound = async (
	store: Store,
	stateFile: RecordFile,
	params: BindParams,
): Promise<Round | Refusal> => {
	const found = await store.get(stateFile);
	if (found === notFound) {
		return refuseFile(store.locate(stateFile), undefined);
	}
	const read = readState(found.text);
	if (!("state" in read)) {
		return refuseFile(store.locate(stateFile), read.property);
	}
	const { binding: name, repository, refBase, setup, regression } = params;
	const { bindings } = read.state;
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
	const state = stateSchema.parse({
		...read.state,
		bindings: { ...bindings, repository: boundList },
		updated_at: Date.now(),
	});
	return { state, version: found.version };
};

const writeState = async (
	store: Store,
	stateFile: RecordFile,
	params: BindParams,
): Promise<Written | Refusal> => {
	for (let round = 0; round < roundLimit; round += 1) {
		const next = await readRound(store, stateFile, params);
		if ("failure" in next) return next;
		const text = `${JSON.stringify(next.state, null, 2)}\n`;
		const ifVersion = next.version;
		const result = await store.upsert(stateFile, text, { ifVersion });
		if (result === "locked") return refuseLocked(store.locate(stateFile));
		if (result === "written") return { state: next.state };
	}
	return refuseConflict(store.locate(stateFile));
};

const verifyBranch = async (
	{ name, address }: Remote,
	branch: string | undefined,
) => {
	if (branch === undefined) return undefined;
	const search = await findBranch(address, branch);
	if (search === "found") return undefined;
	return search === "absent"
		? refuseBranch(name, branch)
		: refuseUnreachable(address);
};

export const bindRepository = async (
	url: string,
	request: Request,
): Promise<ProjectEntry> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedRequest = z.parse(requestSchema, request);
	const found = await getProject(checkedUrl, checkedRequest.project);
	if ("failure" in found) return found;
	const repository = await getRepository(checkedUrl, checkedRequest.repository);
	if ("failure" in repository) return repository;
	const store = open(checkedUrl);
	const stateFile = {
		kind: "project",
		key: found.project.id,
		file: "state",
	} as const;
	const first = await readRound(store, stateFile, checkedRequest).catch(() =>
		refuseConnection(checkedUrl),
	);
	if ("failure" in first) return first;
	const refused = await verifyBranch(repository.record, checkedRequest.refBase);
	if (refused !== undefined) return refused;
	const written = await writeState(store, stateFile, checkedRequest).catch(() =>
		refuseConnection(checkedUrl),
	);
	if ("failure" in written) return written;
	return { project: { ...found.project, state: written.state } };
};
