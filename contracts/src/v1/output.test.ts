import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { KanthordError } from "../error.ts";
import {
	checkOutputFile,
	type Output,
	OutputErrorCode,
	OutputVerdict,
	outputDefinition,
} from "./output.ts";
import { writeRecord } from "./record.ts";

interface OutputCase {
	output: Output;
	verdict: OutputVerdict;
}

const finished: Output = {
	summary: "Added GET /health.",
	decision: "- one-way: `/health` is a public path.",
	remaining: null,
	blocker: null,
	suggestion: "- Add `/health` to the check of the deployment.",
};

const withDirectory = (use: (directory: string) => void): void => {
	const directory = mkdtempSync(join(tmpdir(), "kanthord-output-check-"));
	try {
		use(directory);
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
};

test("happy case: a check returns the output that it read, next to its verdict", () => {
	withDirectory((directory) => {
		const caseList: OutputCase[] = [
			{ output: finished, verdict: OutputVerdict.finished },
			{
				output: { ...finished, blocker: "A ruling on the public path." },
				verdict: OutputVerdict.blocker,
			},
			{
				output: { ...finished, remaining: "- The test of the handler." },
				verdict: OutputVerdict.remaining,
			},
		];
		for (const item of caseList) {
			writeFileSync(
				join(directory, "output.md"),
				writeRecord(outputDefinition, item.output),
			);
			assert.deepEqual(checkOutputFile(directory, "output.md"), {
				verdict: item.verdict,
				errorList: [],
				output: item.output,
			});
		}
	});
});

test("edge case: a check of an incorrect output file returns no output", () => {
	withDirectory((directory) => {
		writeFileSync(join(directory, "output.md"), "## Summary\n\nDone.\n");
		const check = checkOutputFile(directory, "output.md");
		assert.equal(check.verdict, OutputVerdict.incorrect);
		assert.equal(check.output, undefined);
		assert.deepEqual(
			check.errorList.map((error) => error.code),
			["error.output.frontmatter.missing"],
		);
	});
});

test("edge case: a pathname that holds a NUL character throws error.output.file.malformed_pathname before any open", () => {
	withDirectory((directory) => {
		writeFileSync(join(directory, "output.md"), "");
		for (const pathname of [
			"output.md\0",
			"\0/output.md",
			"sub\0dir/output.md",
		]) {
			assert.throws(
				() => checkOutputFile(directory, pathname),
				(error: unknown) =>
					error instanceof KanthordError &&
					error.code === OutputErrorCode.fileMalformedPathname &&
					Object.keys(error.detail).length === 0,
			);
		}
	});
});
