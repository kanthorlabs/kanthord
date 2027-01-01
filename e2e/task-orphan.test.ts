import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { removePath } from "./support/file.ts";
import { readLineList } from "./support/home.ts";
import { readRefusal } from "./support/remote.ts";
import {
	createTaskHome,
	createTaskList,
	locateTask,
	mustRunTask,
	runTask,
	writeDependent,
	writeNamedFile,
} from "./support/task.ts";

type Home = Awaited<ReturnType<typeof createTaskHome>>;

const invalid = "error.task.record.invalid";

const createOrphan = async (home: Home) => {
	const fileList = [
		await writeNamedFile(home.path, "base"),
		await writeDependent(home.path, {
			name: "middle",
			dependencyList: ["base"],
		}),
		await writeDependent(home.path, {
			name: "top",
			dependencyList: ["middle"],
		}),
	];
	const result = await createTaskList(home.path, fileList);
	assert.equal(result.status, 0, result.stderr);
	const [base, middle, top] = readLineList(result.stdout);
	const [baseFile = "", middleFile = ""] = fileList;
	await removePath(locateTask(home, base.id));
	const file = join(locateTask(home, middle.id), "record.md");
	const detail = { file, property: "dependencies" };
	return { middle, top, baseFile, middleFile, detail };
};

const listName = (output: string) =>
	readLineList(output)
		.map(({ name }) => name)
		.sort();

test("says that a stored task lost its dependency until it is stored again", async () => {
	await using home = await createTaskHome();
	const { middle, top, baseFile, middleFile, detail } =
		await createOrphan(home);
	const refused = { code: invalid, detail, status: 1 };

	const shown = await runTask(home.path, ["get", middle.id]);
	const listed = readLineList(await mustRunTask(home.path, ["list"]));
	const dependent = JSON.parse(await mustRunTask(home.path, ["get", top.id]));
	const alone = await createTaskList(home.path, [middleFile]);

	readRefusal(shown, refused);
	assert.equal(listed.length, 2);
	assert.equal(listed[0].error.code, invalid);
	assert.deepEqual(listed[0].error.detail, detail);
	assert.equal(listed[1].id, top.id);
	assert.equal(dependent.id, top.id);
	readRefusal(alone, refused);

	const again = await createTaskList(home.path, [baseFile]);

	assert.equal(again.status, 0, again.stderr);
	const valid = JSON.parse(await mustRunTask(home.path, ["get", middle.id]));
	assert.equal(valid.name, "middle");
	const output = await mustRunTask(home.path, ["list"]);
	assert.deepEqual(listName(output), ["base", "middle", "top"]);
});

test("edge: stores the dependency again next to the file of its task", async () => {
	await using home = await createTaskHome();
	const { middle, baseFile, middleFile } = await createOrphan(home);

	const result = await createTaskList(home.path, [middleFile, baseFile]);

	assert.equal(result.status, 0, result.stderr);
	const taskList = readLineList(result.stdout);
	assert.equal(taskList[0].id, middle.id);
	assert.equal(taskList[1].name, "base");
	assert.deepEqual(taskList[0].waiting.at(-1), {
		reason: "dependency_unfinished",
		dependency: "base",
		status: "pending",
	});
	const output = await mustRunTask(home.path, ["list"]);
	assert.deepEqual(listName(output), ["base", "middle", "top"]);
});

test("edge: finds a cycle through a task that lost its dependency", async () => {
	await using home = await createTaskHome();
	await createOrphan(home);
	const file = await writeDependent(home.path, {
		name: "base",
		dependencyList: ["top"],
	});

	const result = await createTaskList(home.path, [file]);

	readRefusal(result, {
		code: "error.task.dependency.cyclic",
		detail: { file, dependency: "top" },
		status: 1,
	});
});
