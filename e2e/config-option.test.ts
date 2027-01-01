import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { manifest } from "./support/command.ts";
import {
	createHome,
	locateRecord,
	readLineList,
	repositoryRecord,
	runAtHome,
	writeConfig,
	writeText,
} from "./support/home.ts";

const assertValueMissing = async (folder: string, argumentList: string[]) => {
	const result = await runAtHome(folder, ["--json", ...argumentList]);
	assert.equal(result.status, 2, result.stderr);
	assert.equal(result.stdout, "");
	const failure = JSON.parse(result.stderr);
	assert.equal(failure.code, "error.cli.option.value_missing", result.stderr);
	assert.deepEqual(failure.detail, { option: "--config" });
};

test("reads the config file that --config names", async () => {
	await using home = await createHome();
	const store = join(home.path, "other-store");
	await writeText(
		locateRecord(store, "kanthorlabs/kanthord"),
		repositoryRecord,
	);
	const config = join(home.path, "other.json");
	await writeConfig(config, { version: 1, store: pathToFileURL(store).href });

	for (const argumentList of [
		["--config", config],
		[`--config=${config}`],
		["--config", "other.json"],
	]) {
		const result = await runAtHome(home.path, [
			...argumentList,
			"--json",
			"repository",
			"list",
		]);
		assert.equal(result.status, 0, result.stderr);
		const [record] = readLineList(result.stdout);
		assert.equal(record.name, "kanthorlabs/kanthord");
	}
});

test("edge: refuses --config that nothing follows or that is empty", async () => {
	await using home = await createHome();
	await assertValueMissing(home.path, ["--config"]);
	await assertValueMissing(home.path, ["repository", "list", "--config"]);
	await assertValueMissing(home.path, ["--config="]);
	await assertValueMissing(home.path, ["--config", ""]);
});

test("edge: reports the missing value before every other error", async () => {
	await using home = await createHome();
	await assertValueMissing(home.path, ["nope", "--config"]);
	await assertValueMissing(home.path, ["--unknown", "--config="]);
	await assertValueMissing(home.path, ["--json", "--config", ""]);
	await assertValueMissing(home.path, ["--config=", "--config=config.json"]);
	await assertValueMissing(home.path, ["--help", "--config="]);
	await assertValueMissing(home.path, [
		"repository",
		"list",
		"word",
		"--config=",
	]);
});

test("edge: takes a next word that starts with a hyphen as the value", async () => {
	await using home = await createHome();
	const result = await runAtHome(home.path, [
		"--json",
		"--config",
		"--version",
		"repository",
		"list",
	]);
	assert.equal(result.status, 1, result.stderr);
	const failure = JSON.parse(result.stderr);
	assert.equal(failure.code, "error.config.file.missing");
	assert.deepEqual(failure.detail, { file: join(home.path, "--version") });
});

test("edge: refuses --config that is given twice", async () => {
	await using home = await createHome();
	const result = await runAtHome(home.path, [
		"--json",
		"--config=a.json",
		"--config",
		"b.json",
	]);
	assert.equal(result.status, 2, result.stderr);
	const failure = JSON.parse(result.stderr);
	assert.equal(failure.code, "error.cli.option.repeated");
	assert.deepEqual(failure.detail, { option: "--config" });
});

test("edge: does not read the config file for the version", async () => {
	await using home = await createHome();
	const result = await runAtHome(home.path, [
		"--config=absent.json",
		"--version",
	]);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stdout, `${manifest.version}\n`);
});
