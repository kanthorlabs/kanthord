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

type Home = ReturnType<typeof createTaskHome>;

type Denied = { argumentList: string[]; status: string };

const create = (home: Home) =>
	mustCreateTask(home.path, { name: "reset-table", project: projectName }).id;

const assertDenied = (home: Home, { argumentList, status }: Denied) => {
	const [action, id = ""] = argumentList;
	const before = readStoreText(home.path);

	const result = runTask(home.path, argumentList);

	readRefusal(result, {
		code: "error.task.status.not_allowed",
		detail: { task: id, command: `task ${action}`, status },
		status: 1,
	});
	assert.deepEqual(readStoreText(home.path), before);
};

test("refuses to block a paused and a blocked task and to unblock a pending one", () => {
	using home = createTaskHome();
	const id = create(home);
	const block = ["block", id, "--note", "wait"];

	assertDenied(home, { argumentList: ["unblock", id], status: "pending" });
	mustRunTask(home.path, ["pause", id]);
	assertDenied(home, { argumentList: block, status: "paused" });
	mustRunTask(home.path, ["resume", id]);
	mustRunTask(home.path, block);
	assertDenied(home, { argumentList: block, status: "blocked" });
});

test("edge: refuses a note that is missing, empty or of two lines", () => {
	using home = createTaskHome();
	const id = create(home);
	const before = readStoreText(home.path);
	const caseList = [
		{ optionList: [], code: "missing" },
		{ optionList: ["--note", ""], code: "value_missing" },
		{ optionList: ["--note="], code: "value_missing" },
		{ optionList: ["--note"], code: "value_missing" },
		{ optionList: ["--note", "one\ntwo"], code: "invalid" },
		{ optionList: ["--note", "one\rtwo"], code: "invalid" },
	];

	for (const { optionList, code } of caseList) {
		readRefusal(runTask(home.path, ["block", id, ...optionList]), {
			code: `error.cli.option.${code}`,
			detail: { option: "--note" },
			status: 2,
		});
	}
	assert.deepEqual(readStoreText(home.path), before);
});
