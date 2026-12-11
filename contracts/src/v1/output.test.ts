import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { KanthordError } from "../error.ts";
import {
	type CoderOutput,
	coderOutputDefinition,
	FileOutputSource,
	OutputErrorCode,
	OutputVerdict,
} from "./output.ts";

interface CoderOutputFile {
	summary: string;
	decision: string | null;
	remaining: string | null;
	blocker: string | null;
	suggestion: string | null;
}

interface OutputCase {
	file: CoderOutputFile;
	output: CoderOutput;
}

const finished: CoderOutputFile = {
	summary: "Added GET /health.",
	decision: "- one-way: `/health` is a public path.",
	remaining: null,
	blocker: null,
	suggestion: "- Add `/health` to the check of the deployment.",
};

const headingByColumn: Record<keyof CoderOutputFile, string> = {
	summary: "Summary",
	decision: "Decision",
	remaining: "Remaining",
	blocker: "Blocker",
	suggestion: "Suggestion",
};

const fileOf = (file: CoderOutputFile): string =>
	[
		"---",
		"version: 1",
		"---",
		"",
		...Object.entries(headingByColumn).flatMap(([column, heading]) => {
			const content = file[column as keyof CoderOutputFile];
			return content === null
				? [`## ${heading}`, ""]
				: [`## ${heading}`, "", content, ""];
		}),
	].join("\n");

const withDirectory = async (
	use: (directory: string) => Promise<void>,
): Promise<void> => {
	const directory = mkdtempSync(join(tmpdir(), "kanthord-output-check-"));
	try {
		await use(directory);
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
};

const sourceOf = (directory: string): FileOutputSource<CoderOutput> =>
	new FileOutputSource(coderOutputDefinition, directory);

test("happy case: a check returns the output that it read, with the verdict that the schema computed", async () => {
	await withDirectory(async (directory) => {
		const blocker = { ...finished, blocker: "A ruling on the public path." };
		const remaining = { ...finished, remaining: "- The test of the handler." };
		const caseList: OutputCase[] = [
			{
				file: finished,
				output: { ...finished, verdict: OutputVerdict.finished },
			},
			{ file: blocker, output: { ...blocker, verdict: OutputVerdict.blocker } },
			{
				file: remaining,
				output: { ...remaining, verdict: OutputVerdict.remaining },
			},
		];
		for (const item of caseList) {
			writeFileSync(join(directory, "output.md"), fileOf(item.file));
			assert.deepEqual(await sourceOf(directory).check("output.md"), {
				verdict: item.output.verdict,
				errors: [],
				output: item.output,
			});
		}
	});
});

test("edge case: a check of an incorrect output file returns no output", async () => {
	await withDirectory(async (directory) => {
		writeFileSync(join(directory, "output.md"), "## Summary\n\nDone.\n");
		const check = await sourceOf(directory).check("output.md");
		assert.equal(check.verdict, OutputVerdict.incorrect);
		assert.equal(check.output, undefined);
		assert.deepEqual(
			check.errors.map((error) => error.code),
			["error.output.frontmatter.missing"],
		);
	});
});

test("edge case: a pathname that holds a NUL character throws error.output.file.malformed_pathname before any open", async () => {
	await withDirectory(async (directory) => {
		writeFileSync(join(directory, "output.md"), "");
		for (const pathname of [
			"output.md\0",
			"\0/output.md",
			"sub\0dir/output.md",
		]) {
			await assert.rejects(
				sourceOf(directory).check(pathname),
				(error: unknown) =>
					error instanceof KanthordError &&
					error.code === OutputErrorCode.fileMalformedPathname &&
					Object.keys(error.detail).length === 0,
			);
		}
	});
});
