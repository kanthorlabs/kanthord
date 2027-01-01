import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { commandPath } from "./support/command.ts";
import { removePath } from "./support/file.ts";
import { runProgram } from "./support/process/run.ts";
import {
	create,
	createInstance,
	createRemote,
	listFile,
	readRecord,
	readRefusal,
	redirectGithub,
} from "./support/remote.ts";

const taken = (name: string) => ({
	code: "error.repository.name.taken",
	detail: { name },
	status: 1,
});

const wrongOption = {
	code: "error.cli.option.invalid",
	detail: { option: "--name" },
	status: 2,
};

const wrongAddress = {
	code: "error.cli.argument.invalid",
	detail: { argument: "address" },
	status: 2,
};

const startCreate = async (home: string, address: string) => {
	const argumentList = ["repository", "create", address];
	const { status } = await runProgram(commandPath, argumentList, {
		environment: {
			HOME: join(home, "home"),
			XDG_CONFIG_HOME: join(home, "config"),
			XDG_DATA_HOME: join(home, "data"),
			PATH: process.env.PATH,
		},
	});
	return status;
};

test("refuses a second repository with the same name", async () => {
	await using home = await createInstance();
	const first = await createRemote(join(home.path, "first", "api.git"));
	const second = await createRemote(join(home.path, "second", "API.git"));
	assert.equal((await create(home.path, [first])).status, 0);
	const record = await readRecord(home.path, "local/api");

	readRefusal(await create(home.path, [second]), taken("local/api"));

	assert.equal(await readRecord(home.path, "local/api"), record);
});

test("edge: refuses a taken name before git is asked", async () => {
	await using home = await createInstance();
	const folder = join(home.path, "remote", "api.git");
	const address = await createRemote(folder);
	assert.equal((await create(home.path, [address])).status, 0);
	await removePath(folder);

	readRefusal(await create(home.path, [address]), taken("local/api"));
});

test("edge: lets one of many commands at once take a name", async () => {
	await using home = await createInstance();
	const address = await createRemote(join(home.path, "remote", "api.git"));

	const statusList = await Promise.all(
		Array.from({ length: 5 }, () => startCreate(home.path, address)),
	);

	assert.deepEqual(statusList.sort(), [0, 1, 1, 1, 1]);
});

test("edge: stores a repository under the name of --name", async () => {
	await using home = await createInstance();
	const address = await createRemote(join(home.path, "remote", ".git"));
	readRefusal(await create(home.path, [address]), wrongAddress);

	const result = await create(home.path, [address, "--name", "acme/.api_v2-x"]);

	assert.equal(result.status, 0, result.stderr);
	assert.equal(JSON.parse(result.stdout).name, "acme/.api_v2-x");
	assert.ok(
		(await readRecord(home.path, "acme/.api_v2-x")).includes("acme/.api_v2-x"),
	);
});

test("edge: takes a name for a GitHub address that gives none", async () => {
	await using home = await createInstance();
	const folder = join(home.path, "github");
	await createRemote(join(folder, "acme", "a+b.git"));
	await redirectGithub(home.path, folder);

	const address = "git@github.com:acme/a+b.git";
	const result = await create(home.path, [address, "--name=acme/ab"]);

	assert.equal(result.status, 0, result.stderr);
	assert.equal(JSON.parse(result.stdout).name, "acme/ab");
});

test("edge: refuses a name of a wrong form and writes no file", async () => {
	await using home = await createInstance();
	const address = await createRemote(join(home.path, "remote", "api.git"));
	const before = await listFile(home.path);

	for (const name of [
		"Acme/API",
		"../..",
		"acme/.",
		"acme/..",
		"./api",
		"acme",
		"acme/",
		"/api",
		"acme/api/more",
		"acme/a+b",
		"acme/a b",
	]) {
		readRefusal(
			await create(home.path, [address, "--name", name]),
			wrongOption,
		);
	}

	assert.deepEqual(await listFile(home.path), before);
});

test("edge: refuses an address that gives a name of a wrong form", async () => {
	await using home = await createInstance();
	const before = await listFile(home.path);

	for (const address of [
		"https://github.com/acme/..git",
		"https://github.com/acme/...git",
		"git@github.com:acme/.git",
		pathToFileURL(join(home.path, "api", ".git")).href,
		pathToFileURL(join(home.path, "..git")).href,
	]) {
		readRefusal(await create(home.path, [address]), wrongAddress);
	}

	assert.deepEqual(await listFile(home.path), before);
});
