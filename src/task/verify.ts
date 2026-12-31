import { z } from "zod";
import type { Failure, Refusal, Rejection } from "../error.ts";
import { type BranchSearch, findBranch } from "../git/reach.ts";
import { keySchema } from "../key.ts";
import { branchNameSchema } from "../repository/branch.ts";
import { getRepository } from "../repository/get.ts";
import {
	type RepositoryEntry,
	repositoryNameSchema,
} from "../repository/record.ts";
import { refuseUnreachable } from "../repository/refusal.ts";
import { stateSchema } from "./record.ts";
import { refuseTaken } from "./refusal.ts";

const urlSchema = z.string().min(1);

const targetSchema = z.strictObject({
	repository: repositoryNameSchema,
	branch: branchNameSchema,
});

const requestSchema = z.strictObject({
	file: z.string().min(1),
	name: keySchema,
	isTaken: z.boolean(),
	dependencies: z.array(keySchema),
	target: targetSchema.optional(),
});

const requestListSchema = z.array(requestSchema);

const nodeSchema = z.strictObject({
	dependencies: z.array(keySchema),
	status: stateSchema.shape.status.optional(),
	target: targetSchema.optional(),
});

const verifyParamsSchema = z.strictObject({
	nodeByName: z.map(keySchema, nodeSchema),
});

const messageByCode = {
	"error.task.dependency.unknown": "No task has the name of this dependency.",
	"error.task.dependency.discarded": "The dependency is discarded.",
	"error.task.dependency.cyclic":
		"The task reaches itself through this dependency.",
	"error.task.dependency.ref_target_mismatch":
		"The dependency uses the same repository with another ref_target.",
} as const;

export type Target = z.infer<typeof targetSchema>;

export type TaskNode = z.infer<typeof nodeSchema>;

type VerifyParams = z.infer<typeof verifyParamsSchema>;

type DependencyCode = keyof typeof messageByCode;

type Request = z.infer<typeof requestSchema>;

type EntryByName = Map<string, RepositoryEntry>;

type Remote = { address: string; branch: string };

type Answer = {
	entryByName: EntryByName;
	searchByRemote: Map<string, BranchSearch>;
};

type Verified = { rejectionList: Rejection[] };

type Graph = { request: Request; nodeByName: Map<string, TaskNode> };

const addFile = (file: string, failure: Failure): Failure => ({
	...failure,
	detail: { file, ...failure.detail },
});

const readRepositoryList = async (
	url: string,
	requestList: Request[],
): Promise<EntryByName> => {
	const nameList = requestList.flatMap(
		({ target }) => target?.repository ?? [],
	);
	const entryList = await Promise.all(
		[...new Set(nameList)].map(
			async (name) => [name, await getRepository(url, name)] as const,
		),
	);
	return new Map(entryList);
};

const isBroken = (entry: RepositoryEntry) =>
	"failure" in entry && entry.failure.code !== "error.store.repository.unknown";

const nameRemote = ({ address, branch }: Remote) => `${address}\n${branch}`;

const listRemote = (
	{ target }: Request,
	entryByName: EntryByName,
): Remote[] => {
	if (target === undefined) return [];
	const entry = entryByName.get(target.repository);
	if (entry === undefined || "failure" in entry) return [];
	return [{ address: entry.record.address, branch: target.branch }];
};

const searchRemoteList = async (remoteList: Remote[]) => {
	const searchByRemote = new Map<string, BranchSearch>();
	for (const remote of remoteList) {
		const name = nameRemote(remote);
		if (searchByRemote.has(name)) continue;
		const { address, branch } = remote;
		searchByRemote.set(name, await findBranch(address, branch));
	}
	return searchByRemote;
};

const listBranchFailure = (
	request: Request,
	{ entryByName, searchByRemote }: Answer,
): Failure[] => {
	const { file, target } = request;
	if (target === undefined) return [];
	const entry = entryByName.get(target.repository);
	if (entry !== undefined && "failure" in entry) {
		return [addFile(file, entry.failure)];
	}
	const [remote] = listRemote(request, entryByName);
	if (remote === undefined) return [];
	const search = searchByRemote.get(nameRemote(remote));
	if (search === "found") return [];
	if (search === "unreachable") {
		return [addFile(file, refuseUnreachable(remote.address).failure)];
	}
	const { repository, branch } = target;
	return [
		{
			code: "error.repository.branch.unknown",
			message: "The repository has no such branch.",
			detail: { file, repository, branch },
		},
	];
};

const listNameFailure = ({ file, name, isTaken }: Request): Failure[] =>
	isTaken ? [refuseTaken(file, name).failure] : [];

const listReached = (start: string, nodeByName: Map<string, TaskNode>) => {
	const reachedSet = new Set([start]);
	for (const name of reachedSet) {
		const nameList = nodeByName.get(name)?.dependencies ?? [];
		nameList.forEach((next) => {
			reachedSet.add(next);
		});
	}
	return reachedSet;
};

const isOtherBranch = (target: Target | undefined, other: TaskNode["target"]) =>
	target !== undefined &&
	other !== undefined &&
	target.repository === other.repository &&
	target.branch !== other.branch;

const listDependencyCode = (
	dependency: string,
	{ request, nodeByName }: Graph,
): DependencyCode[] => {
	const node = nodeByName.get(dependency);
	if (node === undefined) return ["error.task.dependency.unknown"];
	const { name, isTaken, target } = request;
	const isDiscarded = node.status === "discarded";
	const isCyclic = !isTaken && listReached(dependency, nodeByName).has(name);
	const isMismatched = isOtherBranch(target, node.target);
	return [
		...(isDiscarded ? ["error.task.dependency.discarded" as const] : []),
		...(isCyclic ? ["error.task.dependency.cyclic" as const] : []),
		...(isMismatched
			? ["error.task.dependency.ref_target_mismatch" as const]
			: []),
	];
};

const listDependencyFailure = (graph: Graph): Failure[] => {
	const { file, dependencies } = graph.request;
	return dependencies.flatMap((dependency) =>
		listDependencyCode(dependency, graph).map((code) => ({
			code,
			message: messageByCode[code],
			detail: { file, dependency },
		})),
	);
};

export const verifyTaskList = async (
	url: string,
	requestList: Request[],
	params: VerifyParams,
): Promise<Verified | Refusal> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedList = z.parse(requestListSchema, requestList);
	const checkedParams = z.parse(verifyParamsSchema, params);
	const entryByName = await readRepositoryList(checkedUrl, checkedList);
	const broken = [...entryByName.values()].find(isBroken);
	if (broken !== undefined && "failure" in broken) return broken;
	const remoteList = checkedList.flatMap((request) =>
		listRemote(request, entryByName),
	);
	const searchByRemote = await searchRemoteList(remoteList);
	const answer = { entryByName, searchByRemote };
	const rejectionList = checkedList.map((request) => ({
		failureList: [
			...listBranchFailure(request, answer),
			...listNameFailure(request),
			...listDependencyFailure({
				request,
				nodeByName: checkedParams.nodeByName,
			}),
		],
	}));
	return { rejectionList };
};
