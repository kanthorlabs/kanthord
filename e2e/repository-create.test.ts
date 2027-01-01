import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { runAtHome } from "./support/home.ts";
import {
	commitToRemote,
	create,
	createInstance,
	createRemote,
	readRecord,
} from "./support/remote.ts";

const expectRecord = (address: string, name: string) => ({
	version: 1,
	name,
	address,
	platform: "local",
	template_branch: "{type}/{project}/{task}",
	template_title: "{type}: {title}",
});

test("stores a repository of the disk, prints it and shows it", async () => {
	await using home = await createInstance();
	const folder = join(home.path, "remote", "Api.git");
	const address = await createRemote(folder);
	await commitToRemote(folder);

	const result = await create(home.path, [address]);

	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	const printed = `${JSON.stringify(expectRecord(address, "local/api"))}\n`;
	assert.equal(result.stdout, printed);
	assert.equal(
		await readRecord(home.path, "local/api"),
		`---
version: 1
name: local/api
address: ${address}
platform: local
template_branch: "{type}/{project}/{task}"
template_title: "{type}: {title}"
---
`,
	);
	const shown = await runAtHome(home.path, [
		"--json",
		"repository",
		"get",
		"local/api",
	]);
	assert.equal(shown.stdout, printed, shown.stderr);
});

test("edge: accepts an empty repository and an address without .git", async () => {
	await using home = await createInstance();
	await createRemote(join(home.path, "remote", "empty.git"));
	const address = pathToFileURL(join(home.path, "remote", "empty")).href;

	const result = await create(home.path, [address]);

	assert.equal(result.status, 0, result.stderr);
	assert.deepEqual(
		JSON.parse(result.stdout),
		expectRecord(address, "local/empty"),
	);
});

test("edge: prints text for a person without --json", async () => {
	await using home = await createInstance();
	const address = await createRemote(join(home.path, "remote", "api.git"));

	const result = await runAtHome(home.path, ["repository", "create", address]);

	assert.equal(result.status, 0, result.stderr);
	assert.ok(result.stdout.includes("local/api"), result.stdout);
});
