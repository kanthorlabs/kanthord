import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import {
	create,
	createInstance,
	hasStore,
	readRefusal,
	redirectGithub,
} from "./support/remote.ts";

const assertUnreachable = (home: string, address: string) => {
	readRefusal(create(home, [address]), {
		code: "error.repository.address.unreachable",
		detail: { address },
		status: 1,
	});
	assert.equal(hasStore(home), false, address);
};

test("refuses the address of a folder that is no repository", () => {
	using home = createInstance();
	const folder = join(home.path, "plain");
	mkdirSync(folder);

	assertUnreachable(home.path, pathToFileURL(folder).href);
});

test("edge: refuses the address of a folder that does not exist", () => {
	using home = createInstance();

	assertUnreachable(home.path, pathToFileURL(join(home.path, "absent")).href);
});

test("edge: refuses a GitHub address without a repository", () => {
	using home = createInstance();
	redirectGithub(home.path, join(home.path, "github"));

	assertUnreachable(home.path, "git@github.com:acme/api.git");
});
