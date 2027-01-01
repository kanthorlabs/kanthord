import { test } from "node:test";
import { projectName } from "./support/bind.ts";
import { createTaskHome, mustCreateTask, mustRunTask } from "./support/task.ts";
import { assertUsed } from "./support/unbind.ts";

type Home = Awaited<ReturnType<typeof createTaskHome>>;

const create = async (home: Home, name: string) =>
	(await mustCreateTask(home.path, { name, project: projectName })).id;

test("refuses to remove a binding that a pending task names", async () => {
	await using home = await createTaskHome();
	await create(home, "reset-table");

	await assertUsed(home, ["reset-table"]);
});

test("edge: refuses it for a paused and for a blocked task", async () => {
	const commandList = [
		["pause", []],
		["block", ["--note", "wait"]],
	] as const;
	for (const [command, optionList] of commandList) {
		await using home = await createTaskHome();
		const id = await create(home, "reset-table");
		await mustRunTask(home.path, [command, id, ...optionList]);

		await assertUsed(home, ["reset-table"]);
	}
});

test("edge: names every unfinished task, sorted by name", async () => {
	await using home = await createTaskHome();
	await create(home, "zeta");
	const discarded = await create(home, "middle");
	await create(home, "alpha");
	await mustRunTask(home.path, ["discard", discarded]);

	await assertUsed(home, ["alpha", "zeta"]);
});
