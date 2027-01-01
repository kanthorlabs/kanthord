import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import {
	assertBindRefused,
	bindApi,
	createBindable,
	readBoundState,
} from "./support/bind.ts";
import { writeText } from "./support/home.ts";
import { readText } from "./support/hook.ts";
import { locateProject } from "./support/project.ts";
import { listFile } from "./support/remote.ts";

test("refuses to write a locked state and leaves it and the lock", async () => {
	await using home = await createBindable();
	const folder = locateProject(home.path, home.id);
	const stateFile = join(folder, "state.json");
	const lockFile = `${stateFile}.lock`;
	await writeText(lockFile, "other");
	const before = await readBoundState(home);

	const result = await bindApi(home.path, ["--ref-base", "main"]);

	assertBindRefused(result, {
		code: "error.store.project.locked",
		detail: { file: stateFile },
		status: 1,
	});
	assert.equal(await readBoundState(home), before);
	assert.equal(await readText(folder, "state.json.lock"), "other");
	assert.deepEqual(await listFile(folder), [
		"record.md",
		"state.json",
		"state.json.lock",
	]);
});
