import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { listEntry, makeFolder } from "./support/file.ts";
import { createHome } from "./support/home.ts";
import { locateReport, readReport, runSample } from "./support/sample.ts";

const homePath = join(import.meta.dirname, "support", "home.ts");

const bindPath = join(import.meta.dirname, "support", "bind.ts");

const taskPath = join(import.meta.dirname, "support", "task.ts");

const renderSample = (report: string) => `
	import { test } from "node:test";
	import { createBindable } from ${JSON.stringify(bindPath)};
	import { writeText } from ${JSON.stringify(homePath)};
	import { createTaskHome } from ${JSON.stringify(taskPath)};

	test("takes three homes", async () => {
		await using first = await createTaskHome();
		await using second = await createTaskHome();
		await using third = await createBindable();
		const pathList = [first.path, second.path, third.path];
		await writeText(${JSON.stringify(report)}, JSON.stringify(pathList));
	});
`;

test("leaves no home in the temporary folder when a test file ends", async () => {
	await using folder = await createHome();
	const temporary = join(folder.path, "temporary");
	await makeFolder(temporary);
	const text = renderSample(locateReport(folder.path));

	const result = await runSample(folder.path, { text, temporary });

	assert.equal(result.status, 0, result.stdout);
	const pathList = await readReport(folder.path);
	assert.equal(new Set(pathList).size, 3);
	for (const path of pathList) {
		assert.ok(path.startsWith(join(temporary, "kanthord-home-")), path);
	}
	assert.deepEqual(await listEntry(temporary), ["kanthord-compile-cache"]);
});
