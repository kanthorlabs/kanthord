import assert from "node:assert/strict";
import { test } from "node:test";
import { projectName } from "./support/bind.ts";
import { readRefusal } from "./support/remote.ts";
import {
	createTaskHome,
	mustCreateTask,
	mustRunTask,
	readStoreText,
	runTask,
} from "./support/task.ts";

type Home = Awaited<ReturnType<typeof createTaskHome>>;

type Denied = { argumentList: string[]; status: string };

const create = async (home: Home) =>
	(
		await mustCreateTask(home.path, {
			name: "reset-table",
			project: projectName,
		})
	).id;

const assertDenied = async (home: Home, { argumentList, status }: Denied) => {
	const [action, id = ""] = argumentList;
	const before = await readStoreText(home.path);

	const result = await runTask(home.path, argumentList);

	readRefusal(result, {
		code: "error.task.status.not_allowed",
		detail: { task: id, command: `task ${action}`, status },
		status: 1,
	});
	assert.deepEqual(await readStoreText(home.path), before);
};

test("refuses to block a paused and a blocked task and to unblock a pending one", async () => {
	await using home = await createTaskHome();
	const id = await create(home);
	const block = ["block", id, "--note", "wait"];

	await assertDenied(home, {
		argumentList: ["unblock", id],
		status: "pending",
	});
	await mustRunTask(home.path, ["pause", id]);
	await assertDenied(home, { argumentList: block, status: "paused" });
	await mustRunTask(home.path, ["resume", id]);
	await mustRunTask(home.path, block);
	await assertDenied(home, { argumentList: block, status: "blocked" });
});

test("edge: refuses a note that is missing, empty or of two lines", async () => {
	await using home = await createTaskHome();
	const id = await create(home);
	const before = await readStoreText(home.path);
	const caseList = [
		{ optionList: [], code: "missing" },
		{ optionList: ["--note", ""], code: "value_missing" },
		{ optionList: ["--note="], code: "value_missing" },
		{ optionList: ["--note"], code: "value_missing" },
		{ optionList: ["--note", "one\ntwo"], code: "invalid" },
		{ optionList: ["--note", "one\rtwo"], code: "invalid" },
	];

	for (const { optionList, code } of caseList) {
		readRefusal(await runTask(home.path, ["block", id, ...optionList]), {
			code: `error.cli.option.${code}`,
			detail: { option: "--note" },
			status: 2,
		});
	}
	assert.deepEqual(await readStoreText(home.path), before);
});
