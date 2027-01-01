import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { hasPath, listFileBelow } from "./support/file.ts";
import { createHome } from "./support/home.ts";
import { runSample } from "./support/sample.ts";

const homePath = join(import.meta.dirname, "support", "home.ts");

const renderSample = (runOption: string) => `
	import assert from "node:assert/strict";
	import { test } from "node:test";
	import { createHome, runAtHome } from ${JSON.stringify(homePath)};

	test("runs the command in a home", async () => {
		await using home = await createHome();
		const result = await runAtHome(home.path, ["--version"], ${runOption});
		assert.equal(result.status, 0, result.stderr);
	});
`;

test("keeps the compile cache of the command in the temporary folder", async () => {
	await using temporary = await createHome();

	const result = await runSample(temporary.path, {
		text: renderSample("{}"),
		temporary: temporary.path,
	});

	assert.equal(result.status, 0, result.stdout);
	const cache = join(temporary.path, "kanthord-compile-cache");
	assert.notDeepEqual(await listFileBelow(cache), []);
});

test("edge: keeps the compile cache in the folder that a test gives", async () => {
	await using temporary = await createHome();
	const own = join(temporary.path, "own");
	const runOption = JSON.stringify({
		environment: { NODE_COMPILE_CACHE: own },
	});

	const result = await runSample(temporary.path, {
		text: renderSample(runOption),
		temporary: temporary.path,
	});

	assert.equal(result.status, 0, result.stdout);
	assert.notDeepEqual(await listFileBelow(own), []);
	const cache = join(temporary.path, "kanthord-compile-cache");
	assert.equal(await hasPath(cache), false);
});
