import assert from "node:assert/strict";
import { stat } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { projectName } from "./bind.ts";
import { readLineList } from "./home.ts";
import { placeSchema, resultSchema, textSchema } from "./schema.ts";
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

const changeListSchema = z.array(z.tuple([textSchema, textSchema]));

const errorListSchema = z.array(
	z.strictObject({
		code: textSchema,
		detail: z.record(textSchema, z.json()),
	}),
);

export const taskName = "password-reset-endpoint";

export const createUpdatable = async (home: Home) => {
	const checkedHome = z.parse(placeSchema, home);
	const { id } = await mustCreateTask(checkedHome.path, {
		name: taskName,
		project: projectName,
	});
	return { id, folder: locateTask(checkedHome, id) };
};

export const changeText = (text: string, changeList: Change[]) => {
	const checkedText = z.parse(textSchema, text);
	const checkedChangeList = z.parse(changeListSchema, changeList);
	return checkedChangeList.reduce((changed, [from, to]) => {
		assert.ok(changed.includes(from), from);
		return changed.replace(from, () => to);
	}, checkedText);
};

export const writeChanged = (home: string, changeList: Change[]) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedChangeList = z.parse(changeListSchema, changeList);
	return writeTaskFile(checkedHome, changeText(taskText, checkedChangeList));
};

export const retitle: Change = [
	"# Add the password reset endpoint",
	"# Add the endpoint that resets a password",
];

export const readBoth = (folder: string) => {
	const checkedFolder = z.parse(textSchema, folder);
	return Promise.all(
		["record.md", "state.json"].map(async (name) => ({
			text: await readTaskFile(checkedFolder, name),
			inode: (await stat(join(checkedFolder, name))).ino,
		})),
	);
};

export const listError = (result: Awaited<ReturnType<typeof runTask>>) => {
	const checkedResult = z.parse(resultSchema, result);
	assert.equal(
		checkedResult.status,
		1,
		`${checkedResult.stderr}${checkedResult.stdout}`,
	);
	assert.equal(checkedResult.stdout, "");
	return readLineList(checkedResult.stderr)
		.map(({ code, detail }) => ({ code, detail }))
		.sort((first, second) =>
			JSON.stringify(first).localeCompare(JSON.stringify(second)),
		);
};

export const sortError = (errorList: object[]) => {
	const checkedErrorList = z.parse(errorListSchema, errorList);
	return checkedErrorList.toSorted((first, second) =>
		JSON.stringify(first).localeCompare(JSON.stringify(second)),
	);
};
