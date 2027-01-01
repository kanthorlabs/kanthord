import assert from "node:assert/strict";
import { stat } from "node:fs/promises";
import { join } from "node:path";
import { projectName } from "./bind.ts";
import { readLineList } from "./home.ts";
import type { createTaskHome } from "./task.ts";
import {
	locateTask,
	mustCreateTask,
	readTaskFile,
	type runTask,
	taskText,
	writeTaskFile,
} from "./task.ts";

type Home = Awaited<ReturnType<typeof createTaskHome>>;

type Change = [from: string, to: string];

export const taskName = "password-reset-endpoint";

export const createUpdatable = async (home: Home) => {
	const { id } = await mustCreateTask(home.path, {
		name: taskName,
		project: projectName,
	});
	return { id, folder: locateTask(home, id) };
};

export const changeText = (text: string, changeList: Change[]) =>
	changeList.reduce((changed, [from, to]) => {
		assert.ok(changed.includes(from), from);
		return changed.replace(from, () => to);
	}, text);

export const writeChanged = (home: string, changeList: Change[]) =>
	writeTaskFile(home, changeText(taskText, changeList));

export const retitle: Change = [
	"# Add the password reset endpoint",
	"# Add the endpoint that resets a password",
];

export const readBoth = (folder: string) =>
	Promise.all(
		["record.md", "state.json"].map(async (name) => ({
			text: await readTaskFile(folder, name),
			inode: (await stat(join(folder, name))).ino,
		})),
	);

export const listError = (result: Awaited<ReturnType<typeof runTask>>) => {
	assert.equal(result.status, 1, `${result.stderr}${result.stdout}`);
	assert.equal(result.stdout, "");
	return readLineList(result.stderr)
		.map(({ code, detail }) => ({ code, detail }))
		.sort((first, second) =>
			JSON.stringify(first).localeCompare(JSON.stringify(second)),
		);
};

export const sortError = (errorList: object[]) =>
	errorList.toSorted((first, second) =>
		JSON.stringify(first).localeCompare(JSON.stringify(second)),
	);
