import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { addBranch, locateRemote, mustBind } from "./support/bind.ts";
import { hasPath } from "./support/file.ts";
import { writeText } from "./support/home.ts";
import { readText } from "./support/hook.ts";
import { listFile } from "./support/remote.ts";
import {
	addScriptProject,
	createFromFolder,
	createScriptHome,
	planText,
	runCreate,
	runWriteTask,
	scriptInput,
	scriptProject,
} from "./support/skill-script.ts";
import { mustRunTask, readStoreText } from "./support/task.ts";

const addBoundProject = (home: string) => {
	addScriptProject(home);
	addBranch(locateRemote(home, "api"), "release");
	mustBind(home, [
		scriptProject,
		"repository",
		"api",
		"local/api",
		"--ref-base=release",
	]);
	mustBind(home, [scriptProject, "llm", "sol", "scripted/happy-path:high"]);
};

const showTask = (home: string, name: string) =>
	JSON.parse(mustRunTask(home, ["get", `${scriptProject}/${name}`]));

const pickContent = (home: string, name: string) => {
	const task = showTask(home, name);
	return {
		name: task.name,
		title: task.title,
		coding: task.coding,
		dependencies: task.dependencies,
		bindings: task.bindings,
		limits_time: task.limits_time,
		limits_retry: task.limits_retry,
		verification: task.verification,
		criterion: task.criterion,
		requirement: task.requirement,
	};
};

const bindings = {
	repository: { name: "api", ref_target: "release" },
	llm: { name: "sol" },
};

const renameStory = (text: string) =>
	text.replaceAll("csv-writer", "2026").replaceAll("csv-command", "true");

const assertRefused = (result: ReturnType<typeof runCreate>) => {
	assert.equal(result.status, 2, `${result.stderr}${result.stdout}`);
	assert.equal(result.stdout, "");
};

test("writes one task file for each story, which task create accepts", async () => {
	using home = createScriptHome();
	addBoundProject(home.path);
	const before = readStoreText(home.path);
	const first = join(home.path, ".dev", "first");

	const written = runWriteTask(home.path, ".dev/first");

	assert.equal(written.status, 0, written.stderr);
	assert.deepEqual(readStoreText(home.path), before);
	assert.deepEqual(listFile(first), ["csv-command.md", "csv-writer.md"]);
	const text = await readText(first, "csv-writer.md");
	assert.ok(text.includes("ref_target: null\n"), text);

	const created = createFromFolder(home.path, ".dev/first");

	assert.equal(created.status, 0, created.stderr);
	assert.deepEqual(pickContent(home.path, "csv-writer"), {
		name: "csv-writer",
		title: "write a report as CSV",
		coding: { type: "feat" },
		dependencies: [],
		bindings,
		limits_time: "60m",
		limits_retry: 3,
		verification: { written: "node --test e2e/writer.test.ts" },
		criterion: { written: "The writer writes a file." },
		requirement: "**Build:** a writer.\n\nFollow `AGENTS.md`.",
	});
	assert.deepEqual(pickContent(home.path, "csv-command"), {
		name: "csv-command",
		title: "export a report with a command",
		coding: { type: "feat" },
		dependencies: ["csv-writer"],
		bindings,
		limits_time: "2h",
		limits_retry: 1,
		verification: { exported: "node --test e2e/command.test.ts" },
		criterion: { exported: "The command prints the file." },
		requirement: "**Build:** a command.\n\nFollow `AGENTS.md`.",
	});
	const stored = readStoreText(home.path);

	const again = runWriteTask(home.path, ".dev/second");
	const repeated = createFromFolder(home.path, ".dev/second");

	assert.equal(again.status, 0, again.stderr);
	assert.equal(repeated.status, 0, repeated.stderr);
	assert.deepEqual(readStoreText(home.path), stored);
});

test("edge: refuses a folder that has a file", () => {
	using home = createScriptHome();
	const folder = join(home.path, "task");
	writeText(join(folder, "note.txt"), "note\n");

	const result = runWriteTask(home.path, "task");

	assertRefused(result);
	assert.deepEqual(listFile(folder), ["note.txt"]);
});

test("edge: refuses a call without --project and --task", () => {
	using home = createScriptHome();
	addBoundProject(home.path);
	const before = readStoreText(home.path);

	const resultList = [[], ["--add"], ["--replace"]].map((optionList) =>
		runCreate(home.path, optionList),
	);

	for (const result of resultList) assertRefused(result);
	assert.deepEqual(readStoreText(home.path), before);
});

test("edge: refuses a plan and makes no folder", async () => {
	using home = createScriptHome();
	const plan = planText.replace("[csv-writer]", "[csv-reader]");
	writeText(join(home.path, "plan.md"), plan);

	const result = runWriteTask(home.path, "task");

	assertRefused(result);
	assert.equal(await hasPath(join(home.path, "task")), false);
});

test("edge: keeps a name that YAML does not read as text", () => {
	using home = createScriptHome();
	writeText(join(home.path, "plan.md"), renameStory(planText));
	const input = renameStory(JSON.stringify(scriptInput));
	writeText(join(home.path, "input.json"), input);
	addBoundProject(home.path);

	const written = runWriteTask(home.path, "task");
	const created = createFromFolder(home.path, "task");

	assert.equal(written.status, 0, written.stderr);
	assert.equal(created.status, 0, created.stderr);
	assert.deepEqual(showTask(home.path, "true").dependencies, ["2026"]);
});
