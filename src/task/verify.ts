import { z } from "zod";
import { refuseConnection } from "../connection.ts";
import type { Failure, Refusal, Rejection } from "../error.ts";
import { findBranch } from "../git/reach.ts";
import { keySchema } from "../key.ts";
import { projectIdSchema } from "../project/record.ts";
import { branchNameSchema } from "../repository/branch.ts";
import { getRepository } from "../repository/get.ts";
import { repositoryNameSchema } from "../repository/record.ts";
import { refuseUnreachable } from "../repository/refusal.ts";
import { open } from "../store/open.ts";
import { notFound, type Store } from "../store/store.ts";
import { readStored } from "./record.ts";

const urlSchema = z.string().min(1);

const targetSchema = z.strictObject({
	repository: repositoryNameSchema,
	branch: branchNameSchema,
});

const requestSchema = z.strictObject({
	file: z.string().min(1),
	project_id: projectIdSchema,
	name: keySchema,
	dependencies: z.array(keySchema),
	target: targetSchema.optional(),
});

export type Target = z.infer<typeof targetSchema>;

type Request = z.infer<typeof requestSchema>;

type Found = Rejection | Refusal;

const reject = (failure: Failure): Rejection => ({ failureList: [failure] });

const addFile = (file: string, failure: Failure) =>
	reject({ ...failure, detail: { file, ...failure.detail } });

const verifyBranch = async (
	url: string,
	{ file, target }: Request,
): Promise<Found> => {
	if (target === undefined) return { failureList: [] };
	const { repository, branch } = target;
	const entry = await getRepository(url, repository);
	if ("failure" in entry) {
		const { failure } = entry;
		const isUnknown = failure.code === "error.store.repository.unknown";
		return isUnknown ? addFile(file, failure) : entry;
	}
	const { address } = entry.record;
	const search = await findBranch(address, branch);
	if (search === "found") return { failureList: [] };
	if (search === "unreachable") {
		return addFile(file, refuseUnreachable(address).failure);
	}
	return reject({
		code: "error.repository.branch.unknown",
		message: "The repository has no such branch.",
		detail: { file, repository, branch },
	});
};

const readName = async (store: Store, key: string) => {
	const recordFile = { kind: "task", key, file: "record" } as const;
	const found = await store.get(recordFile).catch(() => undefined);
	if (found === undefined || found === notFound) return undefined;
	const stored = readStored(found.text);
	const isRead =
		"record" in stored &&
		`${stored.record.project_id}/${stored.record.id}` === key;
	return isRead ? stored.record.name : undefined;
};

const hasTask = async (store: Store, { project_id, name }: Request) => {
	const keyList = await store.list({ kind: "task", parent: project_id });
	const nameList = await Promise.all(
		keyList.map((key) => readName(store, key)),
	);
	return nameList.includes(name);
};

const verifyName = async (url: string, request: Request): Promise<Found> => {
	const isTaken = await hasTask(open(url), request).catch(() => undefined);
	if (isTaken === undefined) return refuseConnection(url);
	if (!isTaken) return { failureList: [] };
	const { file, name } = request;
	return reject({
		code: "error.task.name.taken",
		message: "The project has a task with this name.",
		detail: { file, name },
	});
};

const verifyDependency = ({ file, dependencies }: Request): Failure[] =>
	dependencies.map((dependency) => ({
		code: "error.task.dependency.unknown",
		message: "A task cannot have this dependency.",
		detail: { file, dependency },
	}));

export const verifyTask = async (
	url: string,
	request: Request,
): Promise<Found> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedRequest = z.parse(requestSchema, request);
	const branch = await verifyBranch(checkedUrl, checkedRequest);
	if ("failure" in branch) return branch;
	const name = await verifyName(checkedUrl, checkedRequest);
	if ("failure" in name) return name;
	const dependencyList = verifyDependency(checkedRequest);
	return {
		failureList: [
			...branch.failureList,
			...name.failureList,
			...dependencyList,
		],
	};
};
