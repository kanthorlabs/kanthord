import { randomUUID } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { GitIdentity } from "@kanthord/contracts/src/v1/git-identity.ts";
import {
	RepositoryError,
	RepositoryErrorCode,
} from "@kanthord/contracts/src/v1/repository.ts";
import {
	redactSecret,
	secretMatchListOf,
} from "@kanthord/contracts/src/v1/secret.ts";
import { z } from "zod";
import {
	type GitResult,
	git,
	gitByte,
	lastLineOf,
	requireGit,
	Signal,
} from "./git.ts";

export const PublishParams = z.object({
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

interface ChangedBlob {
	object: string;
	path: string;
}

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

const createCheck = async (
	check: string,
	params: PublishParams,
): Promise<void> => {
	const format = requireGit(
		await git(
			["-C", params.copy, "rev-parse", "--show-object-format"],
			params.signal,
		),
	);
	requireGit(
		await git(
			[
				"init",
				"--bare",
				"--quiet",
				"--template=",
				`--object-format=${format.stdout.trim()}`,
				"--",
				check,
			],
			params.signal,
		),
	);
	const info = join(check, "objects", "info");
	await mkdir(info, { recursive: true });
	await writeFile(
		join(info, "alternates"),
		`${resolve(params.copy, "objects")}\n`,
	);
};

const fetchBundle = async (
	check: string,
	params: PublishParams,
): Promise<void> => {
	requireBundle(
		await git(
			["-C", check, "bundle", "verify", "--quiet", params.bundle],
			params.signal,
		),
	);
	const head = requireBundle(
		await git(
			["-C", check, "bundle", "list-heads", params.bundle],
			params.signal,
		),
	);
	if (head.stdout.trim() !== `${params.commit} ${bundleRef}`) {
		throw bundleInvalidOf(otherCommitReason);
	}
	requireBundle(
		await git(
			[
				"-C",
				check,
				"-c",
				"fetch.fsckObjects=true",
				"fetch",
				"--quiet",
				"--no-tags",
				"--no-write-fetch-head",
				params.bundle,
				`+${bundleRef}:${bundleRef}`,
			],
			params.signal,
		),
	);
	if ((await revisionOf(check, bundleRef)) !== params.commit) {
		throw bundleInvalidOf(otherCommitReason);
	}
};

const fetchChecked = async (
	check: string,
	params: PublishParams,
): Promise<string> => {
	const ref = `refs/kanthord/${params.executionId}`;
	requireBundle(
		await git(
			[
				"-C",
				params.copy,
				"fetch",
				"--quiet",
				"--no-tags",
				"--no-write-fetch-head",
				check,
				`+${bundleRef}:${ref}`,
			],
			params.signal,
		),
	);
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

const checkSecret = async (
	check: string,
	params: PublishParams,
): Promise<void> => {
	const diff = await git(
		[
			"-C",
			check,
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
	const batch = await gitByte(["-C", check, "cat-file", "--batch"], {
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

const checkAuthor = async (
	check: string,
	params: PublishParams,
): Promise<void> => {
	const result = await git(
		[
			"-C",
			check,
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

const checkedRefOf = async (params: PublishParams): Promise<string> => {
	const check = `${params.copy}.check-${randomUUID()}`;
	try {
		await createCheck(check, params);
		await fetchBundle(check, params);
		await checkSecret(check, params);
		await checkAuthor(check, params);
		return await fetchChecked(check, params);
	} finally {
		await rm(check, { recursive: true, force: true });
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

export const publishBundle = async (
	value: PublishParams,
): Promise<Published> => {
	const params = z.parse(PublishParams, value);
	const ref = await checkedRefOf(params);
	await push(ref, params);
	return { base: await baseOf(params.copy, params.position) };
};
