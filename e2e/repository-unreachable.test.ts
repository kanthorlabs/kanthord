import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { makeFolder } from "./support/file.ts";
import {
	create,
	createInstance,
	hasStore,
	readRefusal,
	redirectGithub,
} from "./support/remote.ts";

const assertUnreachable = async (home: string, address: string) => {
	readRefusal(await create(home, [address]), {
		code: "error.repository.address.unreachable",
		detail: { address },
		status: 1,
	});
	assert.equal(await hasStore(home), false, address);
};

test("refuses the address of a folder that is no repository", async () => {
	await using home = await createInstance();
	const folder = join(home.path, "plain");
	await makeFolder(folder);

	await assertUnreachable(home.path, pathToFileURL(folder).href);
});

test("edge: refuses the address of a folder that does not exist", async () => {
	await using home = await createInstance();

	await assertUnreachable(
		home.path,
		pathToFileURL(join(home.path, "absent")).href,
	);
});

test("edge: refuses a GitHub address without a repository", async () => {
	await using home = await createInstance();
	await redirectGithub(home.path, join(home.path, "github"));

	await assertUnreachable(home.path, "git@github.com:acme/api.git");
});
