import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { runCommand } from "./support/command.ts";
import { removePath } from "./support/file.ts";
import { writeText } from "./support/home.ts";
import { readText } from "./support/hook.ts";
import {
	copyReferenceProgram,
	referencePath,
	root,
	runReferenceCheck,
} from "./support/reference.ts";

const assertRefusedAndWritten = async (folder: string) => {
	const refused = await runReferenceCheck(folder);
	assert.equal(refused.status, 1, refused.stderr);
	assert.ok(
		refused.stderr.includes("node checks/process/reference.ts --write"),
		refused.stderr,
	);

	const written = await runReferenceCheck(folder, ["--write"]);
	assert.equal(written.status, 0, written.stderr);
	assert.deepEqual(
		await readText(folder, referencePath),
		await readText(root, referencePath),
	);
	assert.equal((await runReferenceCheck(folder)).status, 0);
};

test("accepts the reference of the repository, which has the help text", async () => {
	const result = await runReferenceCheck(root);

	assert.equal(result.status, 0, result.stderr);
	const lineList = (await readText(root, referencePath)).split("\n");
	for (const line of (await runCommand(["--help"])).stdout.split("\n")) {
		assert.ok(lineList.includes(line), line);
	}
});

test("edge: refuses a changed line and writes the file again", async () => {
	await using directory = await copyReferenceProgram();
	const file = join(directory.path, referencePath);
	const text = await readText(directory.path, referencePath);
	await writeText(file, text.replace("Wrong usage", "Wrong use"));

	await assertRefusedAndWritten(directory.path);
});

test("edge: refuses a deleted file and writes it again", async () => {
	await using directory = await copyReferenceProgram();
	await removePath(join(directory.path, referencePath));

	await assertRefusedAndWritten(directory.path);
});
