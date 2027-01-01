import assert from "node:assert/strict";
import { mkdtempDisposable, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { z } from "zod";
import { runProgram } from "./process/run.ts";

const check = resolve(
	import.meta.dirname,
	"..",
	"..",
	"checks",
	"home-path.ts",
);

const textByFileSchema = z.record(z.string(), z.string());

export const runHomePathCheck = async (textByFile: Record<string, string>) => {
	const checkedTextByFile = z.parse(textByFileSchema, textByFile);
	await using directory = await mkdtempDisposable(join(tmpdir(), "home-path-"));
	const cwd = directory.path;
	const started = await runProgram("git", ["init", "--quiet"], { cwd });
	assert.equal(started.status, 0, started.stderr);
	for (const [file, text] of Object.entries(checkedTextByFile)) {
		await writeFile(join(cwd, file), text);
	}
	return await runProgram("node", [check], { cwd });
};
