import { realpath } from "node:fs/promises";
import { resolve } from "node:path";
import {
	dirtySuffix,
	unknownRevision,
} from "@kanthord/contracts/src/v1/execution.ts";
import { git } from "./git.ts";

const codeDirectory = resolve(import.meta.dirname, "..", "..");

export const revisionOf = async (): Promise<string> => {
	const head = await git([
		"-C",
		codeDirectory,
		"rev-parse",
		"--show-toplevel",
		"--verify",
		"HEAD",
	]);
	const status = await git([
		"-C",
		codeDirectory,
		"status",
		"--porcelain",
		"--untracked-files=no",
	]);
	const [top = "", commit = ""] = head.stdout.trim().split("\n");
	const isOwn =
		head.status === 0 &&
		status.status === 0 &&
		top !== "" &&
		(await realpath(top)) === (await realpath(codeDirectory));
	if (!isOwn) {
		return unknownRevision;
	}
	return status.stdout.trim() === "" ? commit : `${commit}${dirtySuffix}`;
};
