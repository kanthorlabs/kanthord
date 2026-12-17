import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { ScenarioError, ScenarioErrorCode } from "./contract.ts";
import { git, isAncestor } from "./git.ts";
import { lastLineOf, runProgram } from "./program.ts";

export interface RemoteParams {
	source: string;
	ref?: string;
	position: string;
	remote: string;
}

export interface ExportParams {
	remote: string;
	position: string;
	directory: string;
}

interface RefLine {
	ref: string;
	commit: string;
}

const mainBranch = "main";
const mainRef = `refs/heads/${mainBranch}`;
const branchPrefix = "refs/heads";
const peeledSuffix = "^{}";
const archiveFile = "position.tar";
const attributeDirectory = "info";
const attributeFile = "attributes";
const wholeArchiveAttribute = "* -export-ignore -export-subst\n";

const lineListOf = (text: string): string[] =>
	text.split("\n").filter((line) => line !== "");

const tagLineListOf = (text: string): RefLine[] => {
	const commitByRef = new Map<string, string>();
	for (const line of lineListOf(text)) {
		const [commit = "", ref = ""] = line.split("\t");
		const isPeeled = ref.endsWith(peeledSuffix);
		const name = isPeeled ? ref.slice(0, -peeledSuffix.length) : ref;
		if (isPeeled || !commitByRef.has(name)) {
			commitByRef.set(name, commit);
		}
	}
	return [...commitByRef].map(([ref, commit]) => ({ ref, commit }));
};

const refLineOf = (line: string): RefLine => {
	const [ref = "", object = "", peeled = ""] = line.split("\t");
	return { ref, commit: peeled === "" ? object : peeled };
};

export const makeRemote = async (params: RemoteParams): Promise<void> => {
	await git([
		"init",
		"--quiet",
		"--bare",
		`--initial-branch=${mainBranch}`,
		params.remote,
	]);
	await git([
		"-C",
		params.remote,
		"fetch",
		"--quiet",
		"--no-tags",
		params.source,
		`${params.ref ?? params.position}:${mainRef}`,
	]);
	const tagList = tagLineListOf(
		await git(["ls-remote", "--tags", params.source]),
	);
	const keptList: string[] = [];
	for (const tag of tagList) {
		if (
			await isAncestor(params.remote, {
				commit: tag.commit,
				of: params.position,
			})
		) {
			keptList.push(`${tag.ref}:${tag.ref}`);
		}
	}
	if (keptList.length === 0) {
		return;
	}
	await git([
		"-C",
		params.remote,
		"fetch",
		"--quiet",
		"--no-tags",
		params.source,
		...keptList,
	]);
};

export const requireAtPosition = async (
	remote: string,
	position: string,
): Promise<void> => {
	const text = await git([
		"-C",
		remote,
		"for-each-ref",
		"--format=%(refname)%09%(objectname)%09%(*objectname)",
	]);
	for (const line of lineListOf(text).map(refLineOf)) {
		const isKept =
			line.commit === position ||
			(await isAncestor(remote, { commit: line.commit, of: position }));
		if (!isKept) {
			throw new ScenarioError(ScenarioErrorCode.remoteAhead, {
				detail: { ref: line.ref },
			});
		}
	}
};

export const bindingOf = (remote: string): string =>
	`${pathToFileURL(remote).href}#${mainBranch}`;

export const branchListOf = async (remote: string): Promise<string[]> =>
	lineListOf(
		await git([
			"-C",
			remote,
			"for-each-ref",
			"--format=%(refname)",
			branchPrefix,
		]),
	).filter((ref) => ref !== mainRef);

export const tipOf = async (remote: string, ref: string): Promise<string> =>
	(await git(["-C", remote, "rev-parse", `${ref}^{commit}`])).trim();

export const exportPosition = async (params: ExportParams): Promise<void> => {
	const archive = join(params.directory, "..", archiveFile);
	const attribute = join(params.remote, attributeDirectory);
	await mkdir(params.directory, { recursive: true });
	await mkdir(attribute, { recursive: true });
	await writeFile(join(attribute, attributeFile), wholeArchiveAttribute);
	await git([
		"-C",
		params.remote,
		"archive",
		"--format=tar",
		"--output",
		archive,
		params.position,
	]);
	const ran = await runProgram("tar", [
		"-x",
		"-f",
		archive,
		"-C",
		params.directory,
	]);
	await rm(archive, { force: true });
	if (ran.status !== 0) {
		throw new Error(`tar failed: ${lastLineOf(ran.stderr)}`);
	}
};
