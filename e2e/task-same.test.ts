import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { readLineList, writeText } from "./support/home.ts";
import {
	createTaskHome,
	createTaskList,
	listTask,
	locateTask,
	readStoreText,
	taskText,
	writeNamedFile,
	writeTaskFile,
	writeVariant,
} from "./support/task.ts";

type Home = Awaited<ReturnType<typeof createStored>>;

type Run = Awaited<ReturnType<typeof createTaskList>>;

type Refused = { code: string; detail: object };

const changedRequirement = taskText.replace(
	"What exists now, what to build, and what must not change.",
	"Something else.",
);

const createStored = async () => {
	const home = await createTaskHome();
	const fileList = await Promise.all(
		["first", "second"].map((name) => writeNamedFile(home.path, name)),
	);
	const result = await createTaskList(home.path, fileList);
	assert.equal(result.status, 0, result.stderr);
	return Object.assign(home, { fileList, output: result.stdout });
};

const assertSame = async (home: Home, result: Run) => {
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	assert.equal(result.stdout, home.output);
	assert.equal((await listTask(home.path, home.id)).length, 2);
};

const assertRefused = (result: Run, { code, detail }: Refused) => {
	assert.equal(result.status, 1, `${result.stderr}${result.stdout}`);
	assert.equal(result.stdout, "");
	const failure = JSON.parse(result.stderr);
	assert.equal(failure.code, code, result.stderr);
	assert.deepEqual(failure.detail, detail, result.stderr);
};

test("prints the stored tasks and writes nothing on a second run", async () => {
	await using home = await createStored();
	const before = await readStoreText(home.path);

	const result = await createTaskList(home.path, home.fileList);

	await assertSame(home, result);
	assert.deepEqual(await readStoreText(home.path), before);
});

test("edge: does not change a stored task for --worker", async () => {
	await using home = await createStored();
	const before = await readStoreText(home.path);

	const result = await createTaskList(home.path, home.fileList, {
		optionList: ["--worker", "homelab"],
	});

	await assertSame(home, result);
	assert.deepEqual(await readStoreText(home.path), before);
});

test("edge: ignores a comment and the order of the keys", async () => {
	await using home = await createStored();
	const before = await readStoreText(home.path);
	const text = taskText
		.replace("limits_time: 60m\nlimits_retry: 3\n", "")
		.replace(
			"version: 1\n",
			"# another comment\nlimits_retry: 3\nlimits_time: 60m\nversion: 1\n",
		);
	const fileList = await Promise.all(
		["first", "second"].map((name) => writeVariant(home.path, { name, text })),
	);

	const result = await createTaskList(home.path, fileList);

	await assertSame(home, result);
	assert.deepEqual(await readStoreText(home.path), before);
});

test("edge: stores only a new file next to the stored ones", async () => {
	await using home = await createStored();
	const before = await readStoreText(home.path);
	const [first = "", second = ""] = home.fileList;
	const third = await writeNamedFile(home.path, "third");

	const result = await createTaskList(home.path, [second, third, first]);

	assert.equal(result.status, 0, result.stderr);
	const [storedFirst, storedSecond] = readLineList(home.output);
	const [printedSecond, printedThird, printedFirst] = readLineList(
		result.stdout,
	);
	assert.deepEqual(printedFirst, storedFirst);
	assert.deepEqual(printedSecond, storedSecond);
	assert.equal(printedThird.name, "third");
	const idList = await listTask(home.path, home.id);
	assert.equal(idList.length, 3);
	assert.ok(idList.includes(printedThird.id), result.stdout);
	const after = new Map((await readStoreText(home.path)) as [string, string][]);
	for (const [path = "", text] of before) {
		assert.equal(after.get(path), text, path);
	}
});

test("edge: refuses a stored name with another Requirement", async () => {
	await using home = await createStored();
	const before = await readStoreText(home.path);
	const file = await writeVariant(home.path, {
		name: "first",
		text: changedRequirement,
	});
	const third = await writeNamedFile(home.path, "third");

	const result = await createTaskList(home.path, [third, file]);

	assertRefused(result, {
		code: "error.task.name.taken",
		detail: { file, name: "first" },
	});
	assert.deepEqual(await readStoreText(home.path), before);
});

test("edge: ends with the error of a stored task that cannot be read", async () => {
	await using home = await createStored();
	const [id] = readLineList(home.output).map((task) => task.id);
	const state = join(locateTask(home, id), "state.json");
	await writeText(state, "junk");
	const before = await readStoreText(home.path);
	const third = await writeNamedFile(home.path, "third");

	const result = await createTaskList(home.path, [third, ...home.fileList]);

	assertRefused(result, {
		code: "error.task.record.unreadable",
		detail: { file: state },
	});
	assert.deepEqual(await readStoreText(home.path), before);
});

test("edge: refuses another content for a name with a broken state.json", async () => {
	await using home = await createStored();
	const [id] = readLineList(home.output).map((task) => task.id);
	await writeText(join(locateTask(home, id), "state.json"), "junk");
	const file = await writeTaskFile(
		home.path,
		changedRequirement.replace("password-reset-endpoint", "first"),
	);

	const result = await createTaskList(home.path, [file]);

	assertRefused(result, {
		code: "error.task.name.taken",
		detail: { file, name: "first" },
	});
});
