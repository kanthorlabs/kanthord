import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { makeFolder } from "./support/file.ts";
import {
	createHome,
	locateConfig,
	locateRecord,
	locateStore,
	readLineList,
	repositoryRecord,
	runAtHome,
	writeConfig,
	writeText,
} from "./support/home.ts";

const argumentList = ["repository", "list", "--json"];

const otherRecord = repositoryRecord.replaceAll(
	"kanthorlabs/kanthord",
	"acme/api",
);

test("prints the record of epic 0 as one JSON object", async () => {
	await using home = await createHome();
	await writeConfig(locateConfig(home.path), { version: 1 });
	const store = locateStore(home.path);
	await writeText(
		locateRecord(store, "kanthorlabs/kanthord"),
		repositoryRecord,
	);

	const result = await runAtHome(home.path, argumentList);

	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	assert.equal(
		result.stdout,
		`${JSON.stringify({
			version: 1,
			name: "kanthorlabs/kanthord",
			address: "git@github.com:kanthorlabs/kanthord.git",
			platform: "github",
			template_branch: "{type}/{project}/{task}",
			template_title: "{type}: {title}",
		})}\n`,
	);
});

test("edge: sorts the repositories by name", async () => {
	await using home = await createHome();
	await writeConfig(locateConfig(home.path), { version: 1 });
	const store = locateStore(home.path);
	await writeText(
		locateRecord(store, "kanthorlabs/kanthord"),
		repositoryRecord,
	);
	await writeText(locateRecord(store, "acme/api"), otherRecord);

	const result = await runAtHome(home.path, argumentList);

	assert.equal(result.status, 0, result.stderr);
	const nameList = readLineList(result.stdout).map((record) => record.name);
	assert.deepEqual(nameList, ["acme/api", "kanthorlabs/kanthord"]);
});

test("edge: prints nothing for an empty store", async () => {
	await using home = await createHome();
	await writeConfig(locateConfig(home.path), { version: 1 });
	const absent = await runAtHome(home.path, argumentList);
	await makeFolder(join(locateStore(home.path), "repository"));
	const empty = await runAtHome(home.path, argumentList);

	for (const result of [absent, empty]) {
		assert.equal(result.status, 0, result.stderr);
		assert.equal(result.stdout, "");
		assert.equal(result.stderr, "");
	}
});

test("edge: prints text for a person without --json", async () => {
	await using home = await createHome();
	await writeConfig(locateConfig(home.path), { version: 1 });
	const store = locateStore(home.path);
	await writeText(
		locateRecord(store, "kanthorlabs/kanthord"),
		repositoryRecord,
	);

	const result = await runAtHome(home.path, ["repository", "list"]);

	assert.equal(result.status, 0, result.stderr);
	assert.ok(result.stdout.includes("kanthorlabs/kanthord"), result.stdout);
});
