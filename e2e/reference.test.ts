import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
	cpSync,
	mkdtempDisposableSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { runCommand } from "./support/command.ts";
import { childLimit } from "./support/limit.ts";

const root = resolve(import.meta.dirname, "..");

const reference = "docs/reference/command.md";

const copiedList = [
	"package.json",
	"src",
	"checks/process/reference.ts",
	reference,
];

const runCheck = (folder: string, argumentList: string[] = []) =>
	spawnSync("node", ["checks/process/reference.ts", ...argumentList], {
		cwd: folder,
		encoding: "utf8",
		timeout: childLimit,
	});

const copyProgram = () => {
	const directory = mkdtempDisposableSync(join(tmpdir(), "reference-"));
	for (const path of copiedList) {
		cpSync(join(root, path), join(directory.path, path), { recursive: true });
	}
	symlinkSync(
		join(root, "node_modules"),
		join(directory.path, "node_modules"),
		"dir",
	);
	return directory;
};

const assertRefusedAndWritten = (folder: string) => {
	const refused = runCheck(folder);
	assert.equal(refused.status, 1, refused.stderr);
	assert.ok(
		refused.stderr.includes("node checks/process/reference.ts --write"),
		refused.stderr,
	);

	const written = runCheck(folder, ["--write"]);
	assert.equal(written.status, 0, written.stderr);
	assert.deepEqual(
		readFileSync(join(folder, reference)),
		readFileSync(join(root, reference)),
	);
	assert.equal(runCheck(folder).status, 0);
};

test("accepts the reference of the repository, which has the help text", () => {
	const result = runCheck(root);

	assert.equal(result.status, 0, result.stderr);
	const lineList = readFileSync(join(root, reference), "utf8").split("\n");
	for (const line of runCommand(["--help"]).stdout.split("\n")) {
		assert.ok(lineList.includes(line), line);
	}
});

test("edge: refuses a changed line and writes the file again", () => {
	using directory = copyProgram();
	const file = join(directory.path, reference);
	const text = readFileSync(file, "utf8");
	writeFileSync(file, text.replace("Wrong usage", "Wrong use"));

	assertRefusedAndWritten(directory.path);
});

test("edge: refuses a deleted file and writes it again", () => {
	using directory = copyProgram();
	rmSync(join(directory.path, reference));

	assertRefusedAndWritten(directory.path);
});
