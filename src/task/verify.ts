import { z } from "zod";
import { refuseConnection } from "../connection.ts";
import type { Failure, Refusal } from "../error.ts";
import { findBranch } from "../git/reach.ts";
import { getRepository } from "../repository/get.ts";
import { repositoryNameSchema } from "../repository/record.ts";
import { refuseUnreachable } from "../repository/refusal.ts";
import { open } from "../store/open.ts";
import { notFound, type Store } from "../store/store.ts";
import { readStored, recordSchema, type TaskRecord } from "./record.ts";

const urlSchema = z.string().min(1);

const requestSchema = z.strictObject({
	file: z.string().min(1),
	repository: repositoryNameSchema,
	record: recordSchema,
});

type Request = z.infer<typeof requestSchema>;

const refuse = (failure: Failure): Refusal => ({ failure });

const addFile = (file: string, failure: Failure) =>
	refuse({ ...failure, detail: { file, ...failure.detail } });

const findUnmatched = ({ criterion, verification }: TaskRecord) => {
	const keyList = Object.keys(verification);
	return (
		[...criterion.keys()].find((key) => !keyList.includes(key)) ??
		keyList.find((key) => !criterion.has(key))
	);
};

const verifyCriterion = ({ file, record }: Request) => {
	const key = findUnmatched(record);
	if (key === undefined) return undefined;
	return refuse({
		code: "error.task.criterion.unmatched",
		message: "A Criterion and a command do not match.",
		detail: { file, key },
	});
};

const verifyBranch = async (
	url: string,
	{ file, repository, record }: Request,
) => {
	const entry = await getRepository(url, repository);
	if ("failure" in entry) {
		const { failure } = entry;
		const isUnknown = failure.code === "error.store.repository.unknown";
		return isUnknown ? addFile(file, failure) : entry;
	}
	const { address } = entry.record;
	const branch = record.bindings.repository.ref_target;
	const search = await findBranch(address, branch);
	if (search === "found") return undefined;
	if (search === "unreachable") {
		return addFile(file, refuseUnreachable(address).failure);
	}
	return refuse({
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

const hasTask = async (store: Store, { project_id, name }: TaskRecord) => {
	const keyList = await store.list({ kind: "task", parent: project_id });
	const nameList = await Promise.all(
		keyList.map((key) => readName(store, key)),
	);
	return nameList.includes(name);
};

const verifyName = async (url: string, { file, record }: Request) => {
	const isTaken = await hasTask(open(url), record).catch(() => undefined);
	if (isTaken === undefined) return refuseConnection(url);
	if (!isTaken) return undefined;
	return refuse({
		code: "error.task.name.taken",
		message: "The project has a task with this name.",
		detail: { file, name: record.name },
	});
};

const verifyDependency = ({ file, record }: Request) => {
	const [dependency] = record.dependencies;
	if (dependency === undefined) return undefined;
	return refuse({
		code: "error.task.dependency.unknown",
		message: "A task cannot have this dependency.",
		detail: { file, dependency },
	});
};

export const verifyTask = async (
	url: string,
	request: Request,
): Promise<Refusal | undefined> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedRequest = z.parse(requestSchema, request);
	return (
		verifyCriterion(checkedRequest) ??
		(await verifyBranch(checkedUrl, checkedRequest)) ??
		(await verifyName(checkedUrl, checkedRequest)) ??
		verifyDependency(checkedRequest)
	);
};
