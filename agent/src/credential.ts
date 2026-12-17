import { lstat, readdir } from "node:fs/promises";
import { join, posix } from "node:path";
import { toLine } from "@kanthord/contracts/src/text.ts";
import {
	ContainerError,
	ErrorCode,
	MountTarget,
	WarningCode,
} from "@kanthord/contracts/src/v1/agent.ts";
import { AbsolutePath } from "@kanthord/contracts/src/v1/path.ts";
import { z } from "zod";

const CredentialPlace = z.strictObject({
	directory: AbsolutePath,
	path: AbsolutePath,
});
export type CredentialPlace = z.infer<typeof CredentialPlace>;

const lockSuffix = ".lock";

const relativeOf = (path: string): string =>
	posix.relative(MountTarget.credential, path);

const isRegularFile = async (path: string): Promise<boolean> => {
	try {
		return (await lstat(path)).isFile();
	} catch {
		return false;
	}
};

const entryListOf = async (directory: string): Promise<string[]> => {
	try {
		return await readdir(directory);
	} catch {
		return [];
	}
};

export const requireCredentialFile = async (
	value: CredentialPlace,
): Promise<void> => {
	const place = z.parse(CredentialPlace, value);
	if (await isRegularFile(join(place.directory, relativeOf(place.path)))) {
		return;
	}
	throw new ContainerError(ErrorCode.credentialMissing, {
		detail: { source: place.directory, path: place.path },
	});
};

export const credentialWarningOf = async (
	value: CredentialPlace,
): Promise<string | undefined> => {
	const place = z.parse(CredentialPlace, value);
	const [first = ""] = relativeOf(place.path).split(posix.sep);
	const otherList = (await entryListOf(place.directory)).filter(
		(entry) => entry !== first && entry !== `${first}${lockSuffix}`,
	);
	const [entry] = otherList.sort();
	if (entry === undefined) {
		return undefined;
	}
	const detail = { source: place.directory, entry, count: otherList.length };
	return `${WarningCode.credentialSharedDirectory} ${toLine(JSON.stringify(detail))}`;
};
