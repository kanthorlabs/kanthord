import assert from "node:assert/strict";
import {
	lstatSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { before, describe, test } from "node:test";
import {
	agent,
	buildImage,
	type Run,
	runArgumentList,
	runContract,
	type Sandbox,
	withSandbox,
} from "./support/agent.ts";

const agentRunLimit = 1;
const outputTarget = "/output";
const outputName = "output.md";
const nestedName = "report/output.md";
const symbolicLinkCode = "error.output.file.symbolic_link";
const missingCode = "error.output.file.missing";
const malformedPathnameCode = "error.output.file.malformed_pathname";

interface OutputText {
	summary: string;
	blocker: string;
}

const outputOf = (text: OutputText): string =>
	[
		"---",
		"version: 1",
		"---",
		"",
		"## Summary",
		"",
		text.summary,
		"",
		"## Decision",
		"",
		"- two-way: The handler is in `server/src/health.ts`.",
		"",
		"## Remaining",
		"",
		"## Blocker",
		"",
		...(text.blocker === "" ? [] : [text.blocker, ""]),
		"## Suggestion",
		"",
	].join("\n");

const finishedOutput = outputOf({ summary: "Added GET /health.", blocker: "" });
const blockerOutput = outputOf({
	summary: "Read the routes.",
	blocker: "A ruling on the public path.",
});

const codeListOf = (run: Run): string[] =>
	run.stderr
		.split("\n")
		.filter((line) => line !== "")
		.map((line) => line.split(" ")[0] ?? "");

const outputDirectoryOf = (sandbox: Sandbox): string => {
	const directory = join(sandbox.directory, "output");
	mkdirSync(directory);
	return directory;
};

const outputRunArgumentListOf = (
	sandbox: Sandbox,
	directory: string,
): string[] =>
	runArgumentList(sandbox, {
		runOptionList: ["--mount", `${directory}:${outputTarget}:rw`],
		prompt: `Write the output file to ${outputTarget}/${outputName}.`,
	});

const validateOutput = (directory: string, pathname: string): Promise<Run> =>
	runContract(["validate-output", directory, pathname]);

const withDirectory = async (
	use: (directory: string) => Promise<void>,
): Promise<void> => {
	const directory = mkdtempSync(join(tmpdir(), "kanthord-output-file-"));
	try {
		await use(directory);
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
};

describe("agent output file", { concurrency: agentRunLimit }, () => {
	before(buildImage);

	test("happy case: the output file that an agent run writes on a mount of its own, at its top and in a nested directory, is finished", async () => {
		await withSandbox(
			[
				{
					tool: "write",
					input: {
						path: `${outputTarget}/${outputName}`,
						content: finishedOutput,
					},
				},
				{
					tool: "write",
					input: {
						path: `${outputTarget}/${nestedName}`,
						content: finishedOutput,
					},
				},
				{ text: "done" },
			],
			async (sandbox) => {
				const directory = outputDirectoryOf(sandbox);
				const run = await agent(outputRunArgumentListOf(sandbox, directory));
				assert.equal(run.status, 0, run.stderr);
				for (const pathname of [outputName, nestedName]) {
					const check = await validateOutput(directory, pathname);
					assert.equal(check.status, 0, check.stderr);
					assert.equal(check.stdout, "finished\n", pathname);
					assert.equal(check.stderr, "", pathname);
				}
			},
		);
	});

	test("edge case: an agent that moves or links its output mount, or links a part of the pathname to a directory of the host, cannot lead the check to another file", async () => {
		await withSandbox(
			[
				{
					tool: "write",
					input: {
						path: `${outputTarget}/${outputName}`,
						content: blockerOutput,
					},
				},
				{
					tool: "write",
					input: { path: `/work/${outputName}`, content: finishedOutput },
				},
				{
					tool: "bash",
					input: {
						command: `mv ${outputTarget} /gone || true; ln -sfnT /work ${outputTarget} || true; ln /work/${outputName} ${outputTarget}/linked.md || true`,
					},
				},
				{ text: "done" },
				{
					tool: "bash",
					input: {
						command: `ln -sf /work/${outputName} ${outputTarget}/${outputName} && mkdir ${outputTarget}/report`,
					},
				},
				{
					tool: "write",
					input: {
						path: `${outputTarget}/${nestedName}`,
						content: finishedOutput,
					},
				},
				{
					tool: "bash",
					input: {
						command: `mv ${outputTarget}/report ${outputTarget}/gone && ln -s ../host ${outputTarget}/report`,
					},
				},
				{ text: "done" },
			],
			async (sandbox) => {
				const directory = outputDirectoryOf(sandbox);
				const host = join(sandbox.directory, "host");
				mkdirSync(host);
				writeFileSync(join(host, outputName), finishedOutput);
				const first = await agent(outputRunArgumentListOf(sandbox, directory));
				assert.equal(first.status, 0, first.stderr);
				const blocker = await validateOutput(directory, outputName);
				assert.equal(blocker.status, 0, blocker.stderr);
				assert.equal(blocker.stdout, "blocker\n");
				assert.ok(lstatSync(directory).isDirectory());
				assert.deepEqual(readdirSync(directory), [outputName]);
				const second = await agent(outputRunArgumentListOf(sandbox, directory));
				assert.equal(second.status, 0, second.stderr);
				assert.ok(lstatSync(join(directory, "report")).isSymbolicLink());
				for (const pathname of [outputName, nestedName]) {
					const check = await validateOutput(directory, pathname);
					assert.equal(check.status, 1, pathname);
					assert.equal(check.stdout, "incorrect\n", pathname);
					assert.deepEqual(codeListOf(check), [symbolicLinkCode], pathname);
				}
			},
		);
	});

	test("edge case: validate-output refuses a pathname that breaks its form before any open, and prints the usage for an empty one", async () => {
		await withDirectory(async (directory) => {
			mkdirSync(join(directory, "sub"));
			writeFileSync(join(directory, "sub", outputName), finishedOutput);
			for (const pathname of [
				`/${outputName}`,
				"..",
				".",
				`sub/../${outputName}`,
				`sub//${outputName}`,
				`./${outputName}`,
				"sub/",
			]) {
				const run = await validateOutput(directory, pathname);
				assert.equal(run.status, 1, pathname);
				assert.equal(run.stdout, "", pathname);
				assert.equal(run.stderr, `${malformedPathnameCode}\n`, pathname);
			}
			const empty = await validateOutput(directory, "");
			assert.equal(empty.status, 2);
			assert.equal(empty.stdout, "");
			assert.ok(empty.stderr.startsWith("Usage:"), empty.stderr);
		});
	});

	test("edge case: a directory that is missing or a file, and a file in the place of a directory of the pathname, are missing, and a symbolic link that the host made as the directory is followed", async () => {
		await withDirectory(async (directory) => {
			const file = join(directory, "file");
			writeFileSync(file, finishedOutput);
			const real = join(directory, "real");
			mkdirSync(real);
			writeFileSync(join(real, outputName), finishedOutput);
			const alias = join(directory, "alias");
			symlinkSync(real, alias);
			for (const item of [
				{ base: join(directory, "missing"), pathname: outputName },
				{ base: file, pathname: outputName },
				{ base: directory, pathname: `file/${outputName}` },
			]) {
				const run = await validateOutput(item.base, item.pathname);
				assert.equal(run.status, 1, item.base);
				assert.equal(run.stdout, "incorrect\n", item.base);
				assert.deepEqual(codeListOf(run), [missingCode], item.base);
			}
			const followed = await validateOutput(alias, outputName);
			assert.equal(followed.status, 0, followed.stderr);
			assert.equal(followed.stdout, "finished\n");
		});
	});
});
