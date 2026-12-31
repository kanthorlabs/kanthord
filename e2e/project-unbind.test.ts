import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import {
	createBindable,
	mustBind,
	projectName,
	readBoundState,
} from "./support/bind.ts";
import { runAtHome } from "./support/home.ts";
import { showProject } from "./support/project-store.ts";
import {
	changeFile,
	createTaskHome,
	locateTask,
	mustCreateTask,
	mustRunTask,
} from "./support/task.ts";
import { mustUnbind, unbind } from "./support/unbind.ts";

type Named = { name: string };

const nameList = ["first", "second", "third"];

const readNameList = (bindingList: Named[]) =>
	bindingList.map(({ name }) => name);

const bindThree = (home: string) => {
	for (const name of nameList) {
		const repository = [projectName, "repository", name, "local/api"];
		mustBind(home, [...repository, "--ref-base=main"]);
		mustBind(home, [projectName, "llm", name, "scripted/happy-path:high"]);
	}
};

test("removes a repository binding and an LLM binding that no task names", () => {
	using home = createBindable();
	bindThree(home.path);
	const before = JSON.parse(readBoundState(home));
	const start = Date.now();

	const first = unbind(home.path, [projectName, "repository", "second"]);
	const printed = mustUnbind(home.path, [home.id, "llm", "second"]);

	assert.equal(first.status, 0, first.stderr);
	assert.equal(first.stderr, "");
	const state = JSON.parse(readBoundState(home));
	assert.ok(state.updated_at >= start && state.updated_at <= Date.now());
	const [repositoryFirst, , repositoryLast] = before.bindings.repository;
	const [llmFirst, , llmLast] = before.bindings.llm;
	assert.deepEqual(state, {
		status: "stopped",
		bindings: {
			repository: [repositoryFirst, repositoryLast],
			llm: [llmFirst, llmLast],
		},
		updated_at: state.updated_at,
	});
	assert.deepEqual(printed.state, state);
	const shown = showProject(home.path, projectName);
	assert.equal(shown.stdout, `${JSON.stringify(printed)}\n`);
});

test("edge: removes a binding that only a discarded or a completed task names", () => {
	using home = createTaskHome();
	const discarded = mustCreateTask(home.path, {
		name: "discarded-task",
		project: projectName,
	});
	const completed = mustCreateTask(home.path, {
		name: "completed-task",
		project: projectName,
	});
	mustRunTask(home.path, ["discard", discarded.id]);
	changeFile(join(locateTask(home, completed.id), "state.json"), {
		from: '"pending"',
		to: '"completed"',
	});

	mustUnbind(home.path, [projectName, "repository", "api"]);
	const printed = mustUnbind(home.path, [projectName, "llm", "luna"]);

	assert.deepEqual(printed.state.bindings, { repository: [], llm: [] });
	assert.equal(printed.tasks.length, 2);
});

test("edge: removes only the binding of the named kind, and prints text", () => {
	using home = createTaskHome();
	mustBind(home.path, [projectName, "llm", "api", "scripted/happy-path:low"]);
	mustCreateTask(home.path, { name: "reset-table", project: projectName });

	const result = runAtHome(home.path, [
		"project",
		"unbind",
		projectName,
		"llm",
		"api",
	]);

	assert.equal(result.status, 0, result.stderr);
	assert.ok(result.stdout.includes(projectName), result.stdout);
	const { bindings } = JSON.parse(readBoundState(home));
	assert.deepEqual(readNameList(bindings.repository), ["api"]);
	assert.deepEqual(readNameList(bindings.llm), ["luna"]);
});
