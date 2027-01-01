import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import {
	create,
	createInstance,
	createRemote,
	readRecord,
	redirectGithub,
} from "./support/remote.ts";

const createGithub = async () => {
	const home = await createInstance();
	const folder = join(home.path, "github");
	await createRemote(join(folder, "Acme", "API.git"));
	await redirectGithub(home.path, folder);
	return home;
};

const assertGithub = async (address: string) => {
	await using home = await createGithub();

	const result = await create(home.path, [address]);

	assert.equal(result.status, 0, result.stderr);
	const record = JSON.parse(result.stdout);
	assert.equal(record.platform, "github");
	assert.equal(record.name, "acme/api");
	assert.equal(record.address, address);
	assert.ok(
		(await readRecord(home.path, "acme/api")).includes(`address: ${address}\n`),
	);
};

test("stores each of the three forms of a GitHub address", async () => {
	for (const address of [
		"git@github.com:Acme/API.git",
		"ssh://git@github.com/Acme/API.git",
		"https://github.com/Acme/API.git",
	]) {
		await assertGithub(address);
	}
});

test("edge: takes a host below github.com as GitHub", async () => {
	await assertGithub("git@kanthorlabs.github.com:Acme/API.git");
});

test("edge: takes an address without .git", async () => {
	await assertGithub("https://github.com/Acme/API");
});
