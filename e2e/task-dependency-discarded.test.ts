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

type Home = Awaited<ReturnType<typeof createTaskHome>>;

const writeChain = async (home: Home) => [
	await writeNamedFile(home.path, "below"),
	await writeDependent(home.path, { name: "above", dependencyList: ["below"] }),
];

const createChain = async (home: Home) => {
	const fileList = await writeChain(home);
	const result = await createTaskList(home.path, fileList);
	assert.equal(result.status, 0, result.stderr);
	const [below, above] = readLineList(result.stdout);
	return { fileList, below: below.id, above: above.id };
};

test("skips two discarded tasks when the command runs again", async () => {
	await using home = await createTaskHome();
	const { fileList, below } = await createChain(home);
	await mustRunTask(home.path, ["discard", below, "--force"]);
	const before = await readStoreText(home.path);

	const result = await createTaskList(home.path, fileList);

	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	const statusList = readLineList(result.stdout).map(
		({ name, state }) => `${name} ${state.status}`,
	);
	assert.deepEqual(statusList, ["below discarded", "above discarded"]);
	assert.deepEqual(await readStoreText(home.path), before);
});

test("edge: refuses a new task that depends on a discarded one", async () => {
	await using home = await createTaskHome();
	const { below, above } = await createChain(home);
	await mustRunTask(home.path, ["discard", below, "--force"]);
	const valid = await writeNamedFile(home.path, "valid");
	const file = await writeDependent(home.path, {
		name: "next",
		dependencyList: ["above"],
	});

	const result = await createTaskList(home.path, [valid, file]);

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
	assert.deepEqual(await listTask(home.path, home.id), [below, above].sort());
});
