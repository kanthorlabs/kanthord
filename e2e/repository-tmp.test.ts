import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { readLineList, runAtHome } from "./support/home.ts";
import {
	create,
	createInstance,
	createRemote,
	readRefusal,
} from "./support/remote.ts";

test("lists and shows a repository whose name ends with .tmp", async () => {
	await using home = await createInstance();
	const address = await createRemote(join(home.path, "remote", "api.git"));
	const nameList = ["acme/api", "acme/api.tmp", "acme.tmp/api"];
	for (const name of nameList) {
		const created = await create(home.path, [address, "--name", name]);
		assert.equal(created.status, 0, created.stderr);
	}

	for (const name of nameList) {
		const shown = await runAtHome(home.path, [
			"--json",
			"repository",
			"get",
			name,
		]);
		assert.equal(shown.status, 0, shown.stderr);
		assert.equal(JSON.parse(shown.stdout).name, name);
	}
	const listed = await runAtHome(home.path, ["--json", "repository", "list"]);
	assert.equal(listed.status, 0, listed.stderr);
	assert.deepEqual(
		readLineList(listed.stdout).map((record) => record.name),
		["acme.tmp/api", "acme/api", "acme/api.tmp"],
	);
	readRefusal(await create(home.path, [address, "--name", "acme/api.tmp"]), {
		code: "error.repository.name.taken",
		detail: { name: "acme/api.tmp" },
		status: 1,
	});
});
