import assert from "node:assert/strict";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import {
	assertBindRefused,
	bindApi,
	createBindable,
	readBoundState,
} from "./support/bind.ts";
import { locateProject } from "./support/project.ts";

test("refuses to write a locked state and leaves it and the lock", () => {
	using home = createBindable();
	const folder = locateProject(home.path, home.id);
	const stateFile = join(folder, "state.json");
	const lockFile = `${stateFile}.lock`;
	writeFileSync(lockFile, "other");
	const before = readBoundState(home);

	const result = bindApi(home.path, ["--ref-base", "main"]);

	assertBindRefused(result, {
		code: "error.store.project.locked",
		detail: { file: stateFile },
		status: 1,
	});
	assert.equal(readBoundState(home), before);
	assert.equal(readFileSync(lockFile, "utf8"), "other");
	assert.deepEqual(readdirSync(folder).sort(), [
		"record.md",
		"state.json",
		"state.json.lock",
	]);
});
