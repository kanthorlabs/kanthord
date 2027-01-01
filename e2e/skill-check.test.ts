import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { mustBind } from "./support/bind.ts";
import { hasPath } from "./support/file.ts";
import { runAtHome, writeText } from "./support/home.ts";
import {
	addScriptProject,
	createFromFolder,
	createScriptHome,
	planText,
	runCheck,
	runWriteTask,
	scriptProject,
} from "./support/skill-script.ts";
import { changeFile, mustRunTask } from "./support/task.ts";

const checkPlan = planText
	.replace("node --test e2e/writer.test.ts", "test -f csv.txt")
	.replace("node --test e2e/command.test.ts", "test -f report.txt");

const checkInput = {
	name: scriptProject,
	bindings: { repository: "kanthord", llm: "sonnet" },
	task: {},
};

const createCheckHome = async () => {
	const home = await createScriptHome();
	await writeText(join(home.path, "plan.md"), checkPlan);
	await writeText(join(home.path, "input.json"), JSON.stringify(checkInput));
	return home;
};

const createTaskByCommand = async (home: string) => {
	await addScriptProject(home);
	await mustBind(home, [
		scriptProject,
		"repository",
		"kanthord",
		"local/api",
		"--ref-base",
		"main",
		"--regression",
		"ok=true",
	]);
	const llm = ["llm", "sonnet", "scripted/happy-path:high"];
	await mustBind(home, [scriptProject, ...llm]);
	const written = await runWriteTask(home, "task");
	assert.equal(written.status, 0, written.stderr);
	const created = await createFromFolder(home, "task");
	assert.equal(created.status, 0, created.stderr);
};

const readReport = async (home: string) => {
	const result = await runCheck(home);
	const context = `${result.stderr}${result.stdout}`;
	assert.equal(result.status, 1, context);
	assert.equal(result.stderr, "", context);
	return result.stdout.trimEnd().split("\n");
};

const assertSound = (lineList: string[]) => {
	const report = lineList.join("\n");
	const summary = lineList.find((line) =>
		line.startsWith("2 tasks of 2 stories, 2 Criteria. "),
	);
	const count =
		"2 of 2 Criterion commands fail, 1 of 1 regression commands pass.";
	assert.ok(summary?.endsWith(count), report);
	const otherList = lineList.filter(
		(line) =>
			line.startsWith("DIFFERENT ") &&
			!line.startsWith("DIFFERENT project ") &&
			!line.startsWith("DIFFERENT repository "),
	);
	assert.deepEqual(otherList, [], report);
};

test("checks the tasks that the commands created, before and after a start", async () => {
	await using home = await createCheckHome();
	await createTaskByCommand(home.path);
	const scriptFolder = ".agents/skills/kanthord/scripts";
	const storeScript = join(home.path, "script", scriptFolder, "store.ts");
	assert.equal(await hasPath(storeScript), false);

	const stopped = await readReport(home.path);
	const start = await runAtHome(home.path, ["project", "start", scriptProject]);
	const started = await readReport(home.path);

	assertSound(stopped);
	assert.equal(start.status, 0, start.stderr);
	assertSound(started);
	const row = "| csv-writer | available |";
	assert.ok(
		started.some((line) => line.startsWith(row)),
		started.join("\n"),
	);
});

test("edge: reports a task that got another title", async () => {
	await using home = await createCheckHome();
	await createTaskByCommand(home.path);
	const file = join(home.path, "task", "csv-writer.md");
	await changeFile(file, {
		from: "# write a report as CSV",
		to: "# write a report as text",
	});
	const task = `${scriptProject}/csv-writer`;
	await mustRunTask(home.path, ["update", task, file]);

	const lineList = await readReport(home.path);

	assert.ok(
		lineList.some((line) => line.startsWith("DIFFERENT task csv-writer")),
		lineList.join("\n"),
	);
});

test("edge: reports a project that the store does not have", async () => {
	await using home = await createCheckHome();

	const lineList = await readReport(home.path);

	const difference = `DIFFERENT project ${scriptProject}: `;
	assert.ok(
		lineList.some((line) => line.startsWith(difference)),
		lineList.join("\n"),
	);
	assert.ok(
		lineList.some((line) => line.startsWith("0 tasks of 2 stories, ")),
		lineList.join("\n"),
	);
});
