import assert from "node:assert/strict";
import { test } from "node:test";
import { readLineList } from "./support/home.ts";
import {
	createTaskHome,
	createTaskList,
	listTask,
	mustRunTask,
	readStoreText,
	writeDependent,
	writeNamedFile,
} from "./support/task.ts";

type Home = ReturnType<typeof createTaskHome>;

const writeChain = (home: Home) => [
	writeNamedFile(home.path, "below"),
	writeDependent(home.path, { name: "above", dependencyList: ["below"] }),
];

const createChain = (home: Home) => {
	const fileList = writeChain(home);
	const result = createTaskList(home.path, fileList);
	assert.equal(result.status, 0, result.stderr);
	const [below, above] = readLineList(result.stdout);
	return { fileList, below: below.id, above: above.id };
};

test("skips two discarded tasks when the command runs again", () => {
	using home = createTaskHome();
	const { fileList, below } = createChain(home);
	mustRunTask(home.path, ["discard", below, "--force"]);
	const before = readStoreText(home.path);

	const result = createTaskList(home.path, fileList);

	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	const statusList = readLineList(result.stdout).map(
		({ name, state }) => `${name} ${state.status}`,
	);
	assert.deepEqual(statusList, ["below discarded", "above discarded"]);
	assert.deepEqual(readStoreText(home.path), before);
});

test("edge: refuses a new task that depends on a discarded one", () => {
	using home = createTaskHome();
	const { below, above } = createChain(home);
	mustRunTask(home.path, ["discard", below, "--force"]);
	const valid = writeNamedFile(home.path, "valid");
	const file = writeDependent(home.path, {
		name: "next",
		dependencyList: ["above"],
	});

	const result = createTaskList(home.path, [valid, file]);

	assert.equal(result.status, 1, result.stderr);
	assert.equal(result.stdout, "");
	const failureList = readLineList(result.stderr).map(({ code, detail }) => ({
		code,
		detail,
	}));
	assert.deepEqual(failureList, [
		{
			code: "error.task.dependency.discarded",
			detail: { file, dependency: "above" },
		},
	]);
	assert.deepEqual(listTask(home.path, home.id), [below, above].sort());
});
