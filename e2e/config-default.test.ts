import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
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

const argumentList = ["--json", "repository", "list"];

type RunParams = { environment?: Record<string, string | undefined> };

const assertListed = async (folder: string, params: RunParams = {}) => {
	const result = await runAtHome(folder, argumentList, params);
	assert.equal(result.status, 0, result.stderr);
	const nameList = readLineList(result.stdout).map((record) => record.name);
	assert.deepEqual(nameList, ["kanthorlabs/kanthord"]);
};

const writeRecord = (store: string) =>
	writeText(locateRecord(store, "kanthorlabs/kanthord"), repositoryRecord);

test("reads the config of XDG_CONFIG_HOME and the store of XDG_DATA_HOME", async () => {
	await using home = await createHome();
	await writeConfig(locateConfig(home.path), { version: 1 });
	await writeRecord(locateStore(home.path));

	await assertListed(home.path);
});

test("edge: reads the config of HOME without an absolute XDG_CONFIG_HOME", async () => {
	await using home = await createHome();
	const store = join(home.path, "store");
	await writeRecord(store);
	await writeConfig(
		join(home.path, "home", ".config", "kanthord", "config.json"),
		{
			version: 1,
			store: pathToFileURL(store).href,
		},
	);
	await writeConfig(join(home.path, "relative", "kanthord", "config.json"), {
		version: 2,
	});

	for (const value of [undefined, "", "relative"]) {
		await assertListed(home.path, { environment: { XDG_CONFIG_HOME: value } });
	}
});

test("edge: lists the store of HOME without an absolute XDG_DATA_HOME", async () => {
	await using home = await createHome();
	await writeConfig(locateConfig(home.path), { version: 1 });
	await writeRecord(join(home.path, "home", ".local", "share", "kanthord"));

	for (const value of [undefined, "", "relative"]) {
		await assertListed(home.path, { environment: { XDG_DATA_HOME: value } });
	}
});

test("edge: names the default file of HOME when it does not exist", async () => {
	await using home = await createHome();
	const result = await runAtHome(home.path, argumentList, {
		environment: { XDG_CONFIG_HOME: undefined },
	});
	assert.equal(result.status, 1, result.stderr);
	const failure = JSON.parse(result.stderr);
	assert.equal(failure.code, "error.config.file.missing");
	assert.deepEqual(failure.detail, {
		file: join(home.path, "home", ".config", "kanthord", "config.json"),
	});
});
