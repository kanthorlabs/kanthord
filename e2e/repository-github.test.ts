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

const createGithub = () => {
	const home = createInstance();
	const folder = join(home.path, "github");
	createRemote(join(folder, "Acme", "API.git"));
	redirectGithub(home.path, folder);
	return home;
};

const assertGithub = (address: string) => {
	using home = createGithub();

	const result = create(home.path, [address]);

	assert.equal(result.status, 0, result.stderr);
	const record = JSON.parse(result.stdout);
	assert.equal(record.platform, "github");
	assert.equal(record.name, "acme/api");
	assert.equal(record.address, address);
	assert.ok(
		readRecord(home.path, "acme/api").includes(`address: ${address}\n`),
	);
};

test("stores each of the three forms of a GitHub address", () => {
	for (const address of [
		"git@github.com:Acme/API.git",
		"ssh://git@github.com/Acme/API.git",
		"https://github.com/Acme/API.git",
	]) {
		assertGithub(address);
	}
});

test("edge: takes a host below github.com as GitHub", () => {
	assertGithub("git@kanthorlabs.github.com:Acme/API.git");
});

test("edge: takes an address without .git", () => {
	assertGithub("https://github.com/Acme/API");
});
