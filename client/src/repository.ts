import { type ChildProcess, spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { access, mkdir, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { withMethod } from "@kanthord/contracts/src/method.ts";
import { Limit } from "@kanthord/contracts/src/parallel.ts";
import { Text } from "@kanthord/contracts/src/text.ts";
import { GitIdentity } from "@kanthord/contracts/src/v1/agent.ts";
import {
	parseRepository,
	RepositoryError,
	RepositoryErrorCode,
} from "@kanthord/contracts/src/v1/repository.ts";
import {
	redactSecret,
	secretMatchListOf,
} from "@kanthord/contracts/src/v1/secret.ts";
import { z } from "zod";

export interface PreparedRepository {
	copy: string;
	commit: string;
	position: string;
}

const Signal = z.instanceof(AbortSignal);

const PublishParams = z.object({
	copy: z.string(),
	bundle: z.string(),
	position: z.string(),
	positionCommit: z.string(),
	commit: z.string(),
	executionId: z.string(),
	taskId: z.string(),
	branch: z.string(),
	identity: GitIdentity,
	signal: Signal,
});
export type PublishParams = z.infer<typeof PublishParams>;

export interface Published {
	base: string;
}

export interface RepositoryStore {
	prepare(
		binding: string | undefined,
		signal: AbortSignal,
	): Promise<PreparedRepository>;
	requireBranch(branch: string): Promise<void>;
	publish(params: PublishParams): Promise<Published>;
}

export const RepositoryStore = withMethod<RepositoryStore>([
	"prepare",
	"requireBranch",
	"publish",
]);

interface GitResult {
	status: number;
	stdout: string;
	stderr: string;
}

interface GitByteResult {
	status: number;
	stdout: Buffer;
	stderr: string;
}

interface GitByteParams {
	input: string;
	signal: AbortSignal;
}

interface ChangedBlob {
	object: string;
	path: string;
}

interface CopyParams {
	address: string;
	position: string;
}

interface UpdateParams extends CopyParams {
	signal: AbortSignal;
}

const allowedProtocol = "file";
const keyLength = 16;
const positionSeparator = "#";
const copySuffix = ".git";
const gitOptionList = [
	"-c",
	"protocol.allow=never",
	"-c",
	`protocol.${allowedProtocol}.allow=always`,
];
const cloneSettingList = [
	"extensions.preciousObjects=true",
	"gc.auto=0",
	"maintenance.auto=false",
];
const copySettingList = [
	["remote.origin.fetch", "+refs/heads/*:refs/heads/*"],
	["core.repositoryformatversion", "1"],
];

const gitEnvironment = (): NodeJS.ProcessEnv => ({
	PATH: process.env.PATH,
	HOME: process.env.HOME,
	GIT_CONFIG_NOSYSTEM: "1",
	GIT_CONFIG_GLOBAL: "/dev/null",
	GIT_TERMINAL_PROMPT: "0",
});

const stoppedReason = "the fetch was stopped";
const bundleRef = "refs/kanthord/head";
const otherCommitReason = "the bundle names another commit";
const submoduleMode = "160000";
const changedStatusList = ["A", "M", "T"];
const rawEntryFieldCount = 5;
const identityFormat = "--format=%H%x00%an%x00%ae%x00%cn%x00%ce";
const nulByte = 0;
const utf16LittleMark = [0xff, 0xfe];
const utf16BigMark = [0xfe, 0xff];
const lineFeedByte = 0x0a;
const missingObject = "missing";
const missingBlobReason = "a changed blob is missing from the copy";

const endGroup = (child: ChildProcess): void => {
	if (child.pid === undefined || child.exitCode !== null) {
		return;
	}
	try {
		process.kill(-child.pid, "SIGTERM");
	} catch {
		return;
	}
};

const git = (
	argumentList: string[],
	signal?: AbortSignal,
): Promise<GitResult> =>
	new Promise((settle) => {
		if (signal?.aborted === true) {
			settle({ status: -1, stdout: "", stderr: stoppedReason });
			return;
		}
		const child = spawn("git", [...gitOptionList, ...argumentList], {
			stdio: ["ignore", "pipe", "pipe"],
			env: gitEnvironment(),
			detached: true,
		});
		let stdout = "";
		let stderr = "";
		child.stdout.setEncoding("utf8");
		child.stderr.setEncoding("utf8");
		child.stdout.on("data", (chunk: string) => {
			stdout += chunk;
		});
		child.stderr.on("data", (chunk: string) => {
			stderr += chunk;
		});
		child.on("error", () => settle({ status: -1, stdout, stderr }));
		child.on("close", (status) =>
			settle({ status: status ?? -1, stdout, stderr }),
		);
		signal?.addEventListener("abort", () => endGroup(child), { once: true });
	});

const gitByte = (
	argumentList: string[],
	params: GitByteParams,
): Promise<GitByteResult> =>
	new Promise((settle) => {
		if (params.signal.aborted) {
			settle({ status: -1, stdout: Buffer.alloc(0), stderr: stoppedReason });
			return;
		}
		const child = spawn("git", [...gitOptionList, ...argumentList], {
			stdio: ["pipe", "pipe", "pipe"],
			env: gitEnvironment(),
			detached: true,
		});
		const chunkList: Buffer[] = [];
		let stderr = "";
		child.stderr.setEncoding("utf8");
		child.stdin.on("error", () => undefined);
		child.stdout.on("data", (chunk: Buffer) => {
			chunkList.push(chunk);
		});
		child.stderr.on("data", (chunk: string) => {
			stderr += chunk;
		});
		child.on("error", () =>
			settle({ status: -1, stdout: Buffer.concat(chunkList), stderr }),
		);
		child.on("close", (status) =>
			settle({
				status: status ?? -1,
				stdout: Buffer.concat(chunkList),
				stderr,
			}),
		);
		params.signal.addEventListener("abort", () => endGroup(child), {
			once: true,
		});
		child.stdin.end(params.input);
	});

const lastLineOf = (text: string): string =>
	text.trim().split("\n").at(-1) ?? "";

const fetchFailed = (result: GitResult): RepositoryError =>
	new RepositoryError(RepositoryErrorCode.fetchFailed, {
		detail: { reason: redactSecret(lastLineOf(result.stderr)) },
	});

const requireGit = (result: GitResult): GitResult => {
	if (result.status !== 0) {
		throw fetchFailed(result);
	}
	return result;
};

const bundleInvalidOf = (reason: string): RepositoryError =>
	new RepositoryError(RepositoryErrorCode.bundleInvalid, {
		detail: { reason: redactSecret(reason) },
	});

const requireBundle = (result: GitResult): GitResult => {
	if (result.status !== 0) {
		throw bundleInvalidOf(lastLineOf(result.stderr));
	}
	return result;
};

const revisionOf = async (
	copy: string,
	ref: string,
): Promise<string | undefined> => {
	const result = await git([
		"-C",
		copy,
		"rev-parse",
		"--verify",
		"--quiet",
		"--end-of-options",
		ref,
	]);
	return result.status === 0 ? result.stdout.trim() : undefined;
};

const fetchBundle = async (params: PublishParams): Promise<string> => {
	const copy = params.copy;
	requireBundle(
		await git(
			["-C", copy, "bundle", "verify", "--quiet", params.bundle],
			params.signal,
		),
	);
	const head = requireBundle(
		await git(
			["-C", copy, "bundle", "list-heads", params.bundle],
			params.signal,
		),
	);
	if (head.stdout.trim() !== `${params.commit} ${bundleRef}`) {
		throw bundleInvalidOf(otherCommitReason);
	}
	const ref = `refs/kanthord/${params.executionId}`;
	requireBundle(
		await git(
			[
				"-C",
				copy,
				"-c",
				"fetch.fsckObjects=true",
				"fetch",
				"--quiet",
				"--no-tags",
				"--no-write-fetch-head",
				params.bundle,
				`+${bundleRef}:${ref}`,
			],
			params.signal,
		),
	);
	if ((await revisionOf(copy, ref)) !== params.commit) {
		await git(["-C", copy, "update-ref", "-d", ref]);
		throw bundleInvalidOf(otherCommitReason);
	}
	return ref;
};

const changedBlobListOf = (text: string): ChangedBlob[] => {
	const fieldList = text.split("\0");
	const blobList: ChangedBlob[] = [];
	for (let at = 0; at + 1 < fieldList.length; at += 2) {
		const partList = (fieldList[at] ?? "").split(" ");
		const [, mode = "", , object = "", status = ""] = partList;
		const isChanged =
			partList.length === rawEntryFieldCount &&
			changedStatusList.includes(status) &&
			mode !== submoduleMode;
		if (isChanged) {
			blobList.push({ object, path: fieldList[at + 1] ?? "" });
		}
	}
	return blobList;
};

const hasMark = (buffer: Buffer, mark: number[]): boolean =>
	mark.every((byte, position) => buffer[position] === byte);

const scanTextOf = (buffer: Buffer): string => {
	if (hasMark(buffer, utf16LittleMark)) {
		return buffer.subarray(utf16LittleMark.length).toString("utf16le");
	}
	if (hasMark(buffer, utf16BigMark)) {
		return Buffer.from(buffer.subarray(utf16BigMark.length))
			.swap16()
			.toString("utf16le");
	}
	if (buffer.includes(nulByte)) {
		return Buffer.from(buffer.filter((byte) => byte !== nulByte)).toString(
			"latin1",
		);
	}
	return buffer.toString("utf8");
};

const secretFoundOf = (blob: ChangedBlob, text: string): void => {
	const match = secretMatchListOf(text)[0];
	if (match !== undefined) {
		throw new RepositoryError(RepositoryErrorCode.secretFound, {
			detail: { object: blob.object, path: blob.path, kind: match.kind },
		});
	}
};

const blobByObjectOf = (output: Buffer): Map<string, Buffer> => {
	const blobByObject = new Map<string, Buffer>();
	let at = 0;
	while (at < output.length) {
		const lineEnd = output.indexOf(lineFeedByte, at);
		const [object = "", type = "", size = "0"] = output
			.subarray(at, lineEnd === -1 ? output.length : lineEnd)
			.toString("utf8")
			.split(" ");
		if (lineEnd === -1 || type === missingObject) {
			return blobByObject;
		}
		const end = lineEnd + 1 + Number(size);
		blobByObject.set(object, output.subarray(lineEnd + 1, end));
		at = end + 1;
	}
	return blobByObject;
};

const requireBlob = (
	blobByObject: Map<string, Buffer>,
	blob: ChangedBlob,
): Buffer => {
	const content = blobByObject.get(blob.object);
	if (content === undefined) {
		throw bundleInvalidOf(missingBlobReason);
	}
	return content;
};

const checkSecret = async (params: PublishParams): Promise<void> => {
	const diff = await git(
		[
			"-C",
			params.copy,
			"diff-tree",
			"-r",
			"--no-renames",
			"-z",
			params.positionCommit,
			params.commit,
		],
		params.signal,
	);
	if (diff.status !== 0) {
		throw bundleInvalidOf(lastLineOf(diff.stderr));
	}
	const blobList = changedBlobListOf(diff.stdout);
	for (const blob of blobList) {
		secretFoundOf(blob, blob.path);
	}
	const batch = await gitByte(["-C", params.copy, "cat-file", "--batch"], {
		input: blobList.map((blob) => `${blob.object}\n`).join(""),
		signal: params.signal,
	});
	if (batch.status !== 0) {
		throw bundleInvalidOf(lastLineOf(batch.stderr));
	}
	const blobByObject = blobByObjectOf(batch.stdout);
	for (const blob of blobList) {
		secretFoundOf(blob, scanTextOf(requireBlob(blobByObject, blob)));
	}
};

const isSameIdentity = (fieldList: string[], identity: GitIdentity): boolean =>
	fieldList[1] === identity.name &&
	fieldList[2] === identity.email &&
	fieldList[3] === identity.name &&
	fieldList[4] === identity.email;

const checkAuthor = async (params: PublishParams): Promise<void> => {
	const result = await git(
		[
			"-C",
			params.copy,
			"rev-list",
			"--no-commit-header",
			identityFormat,
			params.commit,
			`^${params.positionCommit}`,
		],
		params.signal,
	);
	if (result.status !== 0) {
		throw bundleInvalidOf(lastLineOf(result.stderr));
	}
	for (const line of result.stdout.split("\n").filter((item) => item !== "")) {
		const fieldList = line.split("\0");
		if (!isSameIdentity(fieldList, params.identity)) {
			throw new RepositoryError(RepositoryErrorCode.authorUnexpected, {
				detail: { commit: fieldList[0] ?? "" },
			});
		}
	}
};

const leaseRefOf = (params: PublishParams): string =>
	`refs/kanthord/task/${params.taskId}`;

const pushingRefOf = (params: PublishParams): string =>
	`refs/kanthord/pushing/${params.taskId}`;

const leaseOf = async (
	target: string,
	params: PublishParams,
): Promise<string> => {
	const leaseRef = leaseRefOf(params);
	const pushing = await revisionOf(params.copy, pushingRefOf(params));
	const isPushed =
		pushing !== undefined &&
		pushing === (await revisionOf(params.copy, target));
	if (isPushed) {
		requireGit(await git(["-C", params.copy, "update-ref", leaseRef, pushing]));
	}
	return (await revisionOf(params.copy, leaseRef)) ?? "";
};

const push = async (ref: string, params: PublishParams): Promise<void> => {
	const target = `refs/heads/${params.branch}`;
	const lease = await leaseOf(target, params);
	requireGit(
		await git([
			"-C",
			params.copy,
			"update-ref",
			pushingRefOf(params),
			params.commit,
		]),
	);
	const result = await git(
		[
			"-C",
			params.copy,
			"-c",
			"core.hooksPath=/dev/null",
			"push",
			"--quiet",
			`--force-with-lease=${target}:${lease}`,
			"origin",
			`${ref}:${target}`,
		],
		params.signal,
	);
	if (result.status !== 0) {
		throw new RepositoryError(RepositoryErrorCode.pushFailed, {
			detail: { reason: redactSecret(lastLineOf(result.stderr)) },
		});
	}
	requireGit(
		await git([
			"-C",
			params.copy,
			"update-ref",
			leaseRefOf(params),
			params.commit,
		]),
	);
};

const baseOf = async (copy: string, position: string): Promise<string> => {
	if ((await revisionOf(copy, `refs/heads/${position}`)) !== undefined) {
		return position;
	}
	const head = requireGit(
		await git(["-C", copy, "symbolic-ref", "--short", "HEAD"]),
	);
	return head.stdout.trim();
};

const keyOf = (address: string): string =>
	createHash("sha256").update(address).digest("hex").slice(0, keyLength);

const copyParamsOf = (binding: string | undefined): CopyParams => {
	if (binding === undefined) {
		throw new RepositoryError(RepositoryErrorCode.bindingMissing);
	}
	const repository = parseRepository(binding);
	if (repository.protocol !== allowedProtocol) {
		throw new RepositoryError(RepositoryErrorCode.protocolRefused, {
			detail: { protocol: repository.protocol },
		});
	}
	const text = binding.trim();
	return {
		address: text.slice(0, text.indexOf(positionSeparator)),
		position: repository.position,
	};
};

const configure = async (copy: string): Promise<void> => {
	for (const [key = "", value = ""] of copySettingList) {
		requireGit(await git(["-C", copy, "config", key, value]));
	}
};

const createCopy = async (
	copy: string,
	params: UpdateParams,
): Promise<void> => {
	const draft = `${copy}.draft-${randomUUID()}`;
	try {
		requireGit(
			await git(
				[
					"clone",
					"--bare",
					"--quiet",
					...cloneSettingList.map((setting) => `--config=${setting}`),
					"--",
					params.address,
					draft,
				],
				params.signal,
			),
		);
		await configure(draft);
		await rename(draft, copy);
	} finally {
		await rm(draft, { recursive: true, force: true });
	}
};

const isPresent = async (path: string): Promise<boolean> => {
	try {
		await access(path);
		return true;
	} catch {
		return false;
	}
};

const fetchCopy = async (copy: string, signal: AbortSignal): Promise<void> => {
	requireGit(
		await git(["-C", copy, "fetch", "--quiet", "--tags", "origin"], signal),
	);
};

const refreshCopy = async (
	copy: string,
	params: UpdateParams,
): Promise<void> => {
	if (await isPresent(copy)) {
		await fetchCopy(copy, params.signal);
		return;
	}
	await createCopy(copy, params);
};

const commitOf = async (copy: string, position: string): Promise<string> => {
	const result = await git([
		"-C",
		copy,
		"rev-parse",
		"--verify",
		"--quiet",
		"--end-of-options",
		`${position}^{commit}`,
	]);
	if (result.status !== 0) {
		throw new RepositoryError(RepositoryErrorCode.positionMissing, {
			detail: { position },
		});
	}
	return result.stdout.trim();
};

export class FileRepositoryStore implements RepositoryStore {
	readonly #directory: string;
	readonly #limitByCopy = new Map<string, Limit>();

	constructor(directory: string) {
		this.#directory = z.parse(Text, directory);
	}

	async prepare(
		binding: string | undefined,
		signal: AbortSignal,
	): Promise<PreparedRepository> {
		const params = {
			...copyParamsOf(z.parse(Text.optional(), binding)),
			signal: z.parse(Signal, signal),
		};
		const copy = join(this.#directory, `${keyOf(params.address)}${copySuffix}`);
		using _slot = await this.#limitOf(copy).take();
		return await this.#update(copy, params);
	}

	async requireBranch(name: string): Promise<void> {
		const branch = z.parse(Text, name);
		await mkdir(this.#directory, { recursive: true });
		const result = await git([
			"-C",
			this.#directory,
			"check-ref-format",
			"--branch",
			branch,
		]);
		if (result.status !== 0 || result.stdout.trim() !== branch) {
			throw new RepositoryError(RepositoryErrorCode.branchMalformed, {
				detail: { branch },
			});
		}
	}

	async publish(params: PublishParams): Promise<Published> {
		z.parse(PublishParams, params);
		using _slot = await this.#limitOf(params.copy).take();
		const ref = await fetchBundle(params);
		await checkSecret(params);
		await checkAuthor(params);
		await push(ref, params);
		return { base: await baseOf(params.copy, params.position) };
	}

	#limitOf(copy: string): Limit {
		const limit = this.#limitByCopy.get(copy) ?? new Limit(1);
		this.#limitByCopy.set(copy, limit);
		return limit;
	}

	async #update(
		copy: string,
		params: UpdateParams,
	): Promise<PreparedRepository> {
		await mkdir(this.#directory, { recursive: true });
		await refreshCopy(copy, params);
		return {
			copy,
			commit: await commitOf(copy, params.position),
			position: params.position,
		};
	}
}
