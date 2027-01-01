import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import {
	addBranch,
	bindApi,
	createBindable,
	locateRemote,
	projectName,
} from "./bind.ts";
import { readRecord } from "./remote.ts";
import { textSchema } from "./schema.ts";
import { createTaskHome, mustCreateTask, mustRunTask } from "./task.ts";

type Bindable = { path: string; id: string; address: string };

const bindableSchema = z.object({
	path: textSchema,
	id: textSchema,
	address: textSchema,
});

const assertOwnRemote = async (first: Bindable, second: Bindable) => {
	const checkedFirst = z.parse(bindableSchema, first);
	const checkedSecond = z.parse(bindableSchema, second);
	assert.notEqual(checkedFirst.path, checkedSecond.path);
	assert.equal(checkedFirst.id, checkedSecond.id);
	for (const { path, address } of [checkedFirst, checkedSecond]) {
		assert.equal(address, pathToFileURL(locateRemote(path, "api")).href);
		const record = await readRecord(path, "local/api");
		assert.ok(record.includes(address), record);
	}
	await addBranch(locateRemote(checkedSecond.path, "api"), "next");

	const own = await bindApi(checkedSecond.path, ["--ref-base", "next"]);
	const other = await bindApi(checkedFirst.path, ["--ref-base", "next"]);

	assert.equal(own.status, 0, own.stderr);
	assert.equal(other.status, 1, `${other.stderr}${other.stdout}`);
	const failure = JSON.parse(other.stderr);
	assert.equal(failure.code, "error.repository.branch.unknown", other.stderr);
};

export const assertHomeApart = async () => {
	await using first = await createBindable();
	await using second = await createBindable();
	await assertOwnRemote(first, second);

	await using used = await createTaskHome();
	await using unused = await createTaskHome();
	const task = { name: "reset-table", project: projectName };
	const { line } = await mustCreateTask(used.path, task);
	assert.equal(await mustRunTask(used.path, ["list"]), line);
	assert.equal(await mustRunTask(unused.path, ["list"]), "");
	await using later = await createTaskHome();
	assert.equal(await mustRunTask(later.path, ["list"]), "");
	await assertOwnRemote(used, unused);

	return [first, second, used, unused, later].map((home) => home.path);
};
