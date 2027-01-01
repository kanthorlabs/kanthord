import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { makeFolder } from "./support/file.ts";
import {
	createHome,
	locateConfig,
	runAtHome,
	writeConfig,
	writeText,
} from "./support/home.ts";

type FailureParams = { code: string; detail: Record<string, string> };

const assertFailure = async (folder: string, params: FailureParams) => {
	const result = await runAtHome(folder, ["--json", "repository", "list"]);
	assert.equal(result.status, 1, result.stderr);
	assert.equal(result.stdout, "");
	const failure = JSON.parse(result.stderr);
	assert.equal(failure.code, params.code, result.stderr);
	assert.deepEqual(failure.detail, params.detail, result.stderr);
};

test("accepts a config file with every property", async () => {
	await using home = await createHome();
	await writeConfig(locateConfig(home.path), {
		version: 1,
		store: pathToFileURL(join(home.path, "store")).href,
		worker: { name: "home-lab", labels: { os: "linux" }, parallel: 3 },
	});

	const result = await runAtHome(home.path, ["repository", "list"]);

	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stdout, "");
	assert.equal(result.stderr, "");
});

test("edge: refuses a config file that does not exist", async () => {
	await using home = await createHome();
	await assertFailure(home.path, {
		code: "error.config.file.missing",
		detail: { file: locateConfig(home.path) },
	});
});

test("edge: refuses a config file that is not a JSON object", async () => {
	await using home = await createHome();
	const file = locateConfig(home.path);
	const code = "error.config.file.unreadable";
	for (const text of ["{", "", "[]", "null", "1"]) {
		await writeText(file, text);
		await assertFailure(home.path, { code, detail: { file } });
	}
});

test("edge: refuses a config file that cannot be read", async () => {
	await using home = await createHome();
	const file = locateConfig(home.path);
	await makeFolder(file);
	await assertFailure(home.path, {
		code: "error.config.file.unreadable",
		detail: { file },
	});
});

test("edge: names the property that breaks the format", async () => {
	await using home = await createHome();
	const file = locateConfig(home.path);
	const caseList = [
		{ config: {}, property: "version" },
		{ config: { version: 2 }, property: "version" },
		{ config: { version: 1, colour: "red" }, property: "colour" },
		{ config: { version: 1, worker: {} }, property: "worker.name" },
		{
			config: { version: 1, worker: { name: "a--b" } },
			property: "worker.name",
		},
		{
			config: { version: 1, worker: { name: "a", colour: "red" } },
			property: "worker.colour",
		},
		{
			config: { version: 1, worker: { name: "a", labels: { os: 1 } } },
			property: "worker.labels.os",
		},
		{
			config: { version: 1, worker: { name: "a", parallel: 0 } },
			property: "worker.parallel",
		},
		{
			config: { version: 1, worker: { name: "a", parallel: 1.5 } },
			property: "worker.parallel",
		},
	];
	for (const { config, property } of caseList) {
		await writeConfig(file, config);
		await assertFailure(home.path, {
			code: "error.config.file.invalid",
			detail: { file, property },
		});
	}
});

test("edge: refuses a store that is no file URL with an absolute path", async () => {
	await using home = await createHome();
	const file = locateConfig(home.path);
	for (const store of [
		"/srv/kanthord",
		"s3://bucket/kanthord",
		"file://host/srv/kanthord",
		"file://localhost/srv/kanthord",
		"file:srv/kanthord",
		"file://",
		"file:///srv/kanthord?a=1",
		"file:///srv/kanthord#a",
		"file:///srv%2Fkanthord",
		1,
	]) {
		await writeConfig(file, { version: 1, store });
		await assertFailure(home.path, {
			code: "error.config.file.invalid",
			detail: { file, property: "store" },
		});
	}
});

test("edge: needs no config file for help, version and a wrong command line", async () => {
	await using home = await createHome();
	assert.equal((await runAtHome(home.path, ["--version"])).status, 0);
	assert.equal((await runAtHome(home.path, ["--help"])).status, 0);
	const help = await runAtHome(home.path, ["repository", "list", "--help"]);
	assert.equal(help.status, 0, help.stderr);
	const wrong = await runAtHome(home.path, ["repository", "nope"]);
	assert.equal(wrong.status, 2, wrong.stderr);
	assert.equal(wrong.stderr.split(": ")[0], "error.cli.command.unknown");
});
