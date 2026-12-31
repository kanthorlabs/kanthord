import { test } from "node:test";
import { projectName } from "./support/bind.ts";
import { createTaskHome, mustCreateTask, mustRunTask } from "./support/task.ts";
import { assertUsed } from "./support/unbind.ts";

type Home = ReturnType<typeof createTaskHome>;

const create = (home: Home, name: string) =>
	mustCreateTask(home.path, { name, project: projectName }).id;

test("refuses to remove a binding that a pending task names", () => {
	using home = createTaskHome();
	create(home, "reset-table");

	assertUsed(home, ["reset-table"]);
});

test("edge: refuses it for a paused and for a blocked task", () => {
	const commandList = [
		["pause", []],
		["block", ["--note", "wait"]],
	] as const;
	for (const [command, optionList] of commandList) {
		using home = createTaskHome();
		const id = create(home, "reset-table");
		mustRunTask(home.path, [command, id, ...optionList]);

		assertUsed(home, ["reset-table"]);
	}
});

test("edge: names every unfinished task, sorted by name", () => {
	using home = createTaskHome();
	create(home, "zeta");
	const discarded = create(home, "middle");
	create(home, "alpha");
	mustRunTask(home.path, ["discard", discarded]);

	assertUsed(home, ["alpha", "zeta"]);
});
