import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import {
	cpSync,
	type DisposableTempDir,
	mkdirSync,
	mkdtempDisposableSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

export type FileByPath = Record<string, string>;

export interface Run {
	status: number | null;
	output: string;
}

interface RunParams {
	directory: string;
	command: string;
	argumentList: string[];
	environment?: NodeJS.ProcessEnv;
}

interface Refusal {
	path: string;
	source: string;
	reason: string;
}

interface Entry {
	path: string;
	kind: string;
	reason: string;
}

export const repository = resolve(import.meta.dirname, "..", "..");
const gateFileList = [
	"package.json",
	"biome.json",
	"tsconfig.json",
	"checks",
	".husky/pre-commit",
	".husky/pre-push",
	".husky/commit-msg",
];
export const listPath = "checks/e2e-first.json";

export const lineListOf = (...lineList: string[]): string =>
	[...lineList, ""].join("\n");

export const assertImport = 'import assert from "node:assert/strict";';
export const testImport = 'import { test } from "node:test";';
export const zodImport = 'import { z } from "zod";';
export const happyTitle = '"happy case: one is one"';
export const holdWord = "sleep";

export const caseOf = (call: string, title: string): string[] => [
	`${call}(${title}, () => {`,
	"\tassert.equal(1, 1);",
	"});",
];

export const indent = (lineList: string[]): string[] =>
	lineList.map((line) => `\t${line}`);

export const testSourceOf = (...lineList: string[]): string =>
	lineListOf(assertImport, testImport, "", ...lineList);

export const listOf = (entryList: Entry[]): string =>
	`${JSON.stringify(entryList, null, "\t")}\n`;

export const cleanSource = "export const answer = 42;\n";
export const passingTest = testSourceOf(...caseOf("test", happyTitle));

const environment = Object.fromEntries(
	Object.entries(process.env).filter(
		([key]) =>
			key !== "NODE_TEST_CONTEXT" &&
			!key.startsWith("GIT_") &&
			!key.startsWith("pnpm_"),
	),
);

export const run = (params: RunParams): Promise<Run> =>
	new Promise((settle) => {
		execFile(
			params.command,
			params.argumentList,
			{
				cwd: params.directory,
				encoding: "utf8",
				env: { ...environment, ...params.environment },
			},
			(error, stdout, stderr) => {
				const code = error === null ? 0 : error.code;
				settle({
					status: typeof code === "number" ? code : null,
					output: `${stdout}${stderr}`,
				});
			},
		);
	});

export const writeFileByPath = (
	directory: string,
	fileByPath: FileByPath,
): void => {
	for (const [path, content] of Object.entries(fileByPath)) {
		mkdirSync(dirname(join(directory, path)), { recursive: true });
		writeFileSync(join(directory, path), content);
	}
};

const copyGate = (directory: string): void => {
	for (const file of gateFileList) {
		cpSync(join(repository, file), join(directory, file), {
			recursive: true,
		});
	}
};

export const projectDirectory = (): DisposableTempDir =>
	mkdtempDisposableSync(join(tmpdir(), "kanthord-gate-"));

export const writeProject = (
	directory: string,
	fileByPath: FileByPath,
): void => {
	copyGate(directory);
	symlinkSync(
		join(repository, "node_modules"),
		join(directory, "node_modules"),
	);
	writeFileByPath(directory, {
		"src/answer.ts": cleanSource,
		"e2e/answer.test.ts": passingTest,
		[listPath]: listOf([]),
		...fileByPath,
	});
};

export const gate = async (fileByPath: FileByPath): Promise<Run> => {
	using project = projectDirectory();
	writeProject(project.path, fileByPath);
	return await run({
		directory: project.path,
		command: "node",
		argumentList: ["--run", "check"],
	});
};

export const git = (directory: string, argumentList: string[]): Promise<Run> =>
	run({ directory, command: "git", argumentList });

export const push = (directory: string, argumentList: string[]): Promise<Run> =>
	git(directory, ["push", "--quiet", "origin", ...argumentList]);

const headingMark = "━━━";
const hiddenDiagnosticMark = "Diagnostics not shown";

const blockListOf = (output: string): string[] => {
	const blockList: string[][] = [];
	for (const line of output.split("\n")) {
		if (blockList.length === 0 || line.endsWith(headingMark)) {
			blockList.push([]);
		}
		blockList.at(-1)?.push(line);
	}
	return blockList.flatMap((lineList) =>
		lineList.some((line) => line.includes(headingMark))
			? [lineList.join("\n")]
			: lineList,
	);
};

const isReported = (output: string, refusal: Refusal): boolean =>
	blockListOf(output).some(
		(block) =>
			(block.startsWith(`${refusal.path}:`) ||
				block.startsWith(`${refusal.path} `)) &&
			block.includes(refusal.reason),
	);

export const refuse = (result: Run, reason: RegExp): void => {
	assert.notEqual(result.status, 0, result.output);
	assert.match(result.output, reason);
};

export const accept = (result: Run): void => {
	assert.equal(result.status, 0, result.output);
};

export const refusalListOf = (
	reason: string,
	sourceByPath: FileByPath,
): Refusal[] =>
	Object.entries(sourceByPath).map(([path, source]) => ({
		path,
		source,
		reason,
	}));

export const refuseEach = async (
	refusalList: Refusal[],
	fileByPath: FileByPath = {},
): Promise<Run> => {
	const result = await gate({
		...fileByPath,
		...Object.fromEntries(
			refusalList.map((refusal) => [refusal.path, refusal.source]),
		),
	});
	assert.notEqual(result.status, 0, result.output);
	assert.ok(!result.output.includes(hiddenDiagnosticMark), result.output);
	assert.deepEqual(
		refusalList.filter((refusal) => !isReported(result.output, refusal)),
		[],
		result.output,
	);
	return result;
};
