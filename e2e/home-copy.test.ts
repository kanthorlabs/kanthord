import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { makeFolder } from "./support/file.ts";
import { createHome } from "./support/home.ts";
import { assertHomeApart } from "./support/home-apart.ts";
import { locateReport, readReport, runSample } from "./support/sample.ts";

const homePath = join(import.meta.dirname, "support", "home.ts");

const apartPath = join(import.meta.dirname, "support", "home-apart.ts");

const renderSample = (report: string) => `
	import { test } from "node:test";
	import { writeText } from ${JSON.stringify(homePath)};
	import { assertHomeApart } from ${JSON.stringify(apartPath)};

	test("gives each call its own copy", async () => {
		const pathList = await assertHomeApart();
		await writeText(${JSON.stringify(report)}, JSON.stringify(pathList));
	});
`;

test("gives each call a home of its own that has the same project", async () => {
	await assertHomeApart();
});

test("edge: does it in a temporary directory with a space in its path", async () => {
	await using folder = await createHome();
	const temporary = join(folder.path, "with space");
	await makeFolder(temporary);
	const text = renderSample(locateReport(folder.path));

	const result = await runSample(folder.path, { text, temporary });

	assert.equal(result.status, 0, result.stdout);
	const pathList = await readReport(folder.path);
	assert.equal(pathList.length, 5);
	for (const path of pathList) {
		assert.ok(path.startsWith(join(temporary, "kanthord-home-")), path);
	}
});
