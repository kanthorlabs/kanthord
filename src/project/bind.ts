import { z } from "zod";
import type { Failure, Refusal } from "../error.ts";
import { findBranch } from "../git/reach.ts";
import { findModel } from "../harness/model.ts";
import { keySchema } from "../key.ts";
import { branchNameSchema } from "../repository/branch.ts";
import { getRepository } from "../repository/get.ts";
import { repositoryNameSchema } from "../repository/record.ts";
import { refuseUnreachable } from "../repository/refusal.ts";
import {
	commandSchema,
	modelSchema,
	regressionListSchema,
	splitModel,
} from "./binding.ts";
import { getProject } from "./get.ts";
import { type ProjectEntry, projectArgumentSchema } from "./record.ts";
import { checkState, writeState } from "./write.ts";

const urlSchema = z.string().min(1);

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

const modelRequestSchema = z.strictObject({
	project: projectArgumentSchema,
	binding: keySchema,
	model: modelSchema,
});

type ModelRequest = {
	project: string;
	binding: string;
	model: string;
};

type Remote = { name: string; address: string };

const refuse = (failure: Failure): Refusal => ({ failure });

const refuseBranch = (repository: string, branch: string) =>
	refuse({
		code: "error.repository.branch.unknown",
		message: "The repository has no such branch.",
		detail: { repository, branch },
	});

const refuseModel = (model: string) =>
	refuse({
		code: "error.agent.model.unknown",
		message: "pi does not know the model.",
		detail: { model },
	});

const refuseLogin = (provider: string) =>
	refuse({
		code: "error.agent.login.missing",
		message: "pi has no login for the provider.",
		detail: { provider },
	});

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

const verifyModel = async (model: string) => {
	const { provider, modelId } = splitModel(model);
	const search = await findModel(provider, modelId);
	if (search === "found") return undefined;
	return search === "unknown"
		? refuseModel(`${provider}/${modelId}`)
		: refuseLogin(provider);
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
	const { project, ...change } = checkedRequest;
	const { id } = found.project;
	const first = await checkState(checkedUrl, { id, change });
	if (first !== undefined) return first;
	const refused = await verifyBranch(repository.record, checkedRequest.refBase);
	if (refused !== undefined) return refused;
	const written = await writeState(checkedUrl, { id, change });
	if ("failure" in written) return written;
	return { project: { ...found.project, state: written.state } };
};

export const bindModel = async (
	url: string,
	request: ModelRequest,
): Promise<ProjectEntry> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedRequest = z.parse(modelRequestSchema, request);
	const found = await getProject(checkedUrl, checkedRequest.project);
	if ("failure" in found) return found;
	const refused = await verifyModel(checkedRequest.model);
	if (refused !== undefined) return refused;
	const { project, ...change } = checkedRequest;
	const { id } = found.project;
	const written = await writeState(checkedUrl, { id, change });
	if ("failure" in written) return written;
	return { project: { ...found.project, state: written.state } };
};
