import assert from "node:assert/strict";
import { test } from "node:test";
import {
	addBranch,
	assertBindRefused,
	bindApi,
	createBindable,
	locateRemote,
	readBoundState,
} from "./support/bind.ts";
import { removePath } from "./support/file.ts";

const assertUnknown = (result: ReturnType<typeof bindApi>, branch: string) => {
	assertBindRefused(result, {
		code: "error.repository.branch.unknown",
		detail: { repository: "local/api", branch },
		status: 1,
	});
};

test("refuses a --ref-base that the repository does not have", () => {
	using home = createBindable();
	const before = readBoundState(home);

	const result = bindApi(home.path, ["--ref-base", "absent"]);

	assertUnknown(result, "absent");
	assert.equal(readBoundState(home), before);
});

test("edge: refuses a branch that is only the end of a ref", () => {
	using home = createBindable();
	const folder = locateRemote(home.path, "api");
	addBranch(folder, "refs/heads/next");
	addBranch(folder, "work/last");
	const before = readBoundState(home);

	for (const branch of ["next", "last"]) {
		assertUnknown(bindApi(home.path, ["--ref-base", branch]), branch);
	}
	assert.equal(readBoundState(home), before);
});

test("edge: refuses another branch for a binding that exists", () => {
	using home = createBindable();
	const bound = bindApi(home.path, ["--ref-base", "main"]);
	assert.equal(bound.status, 0, bound.stderr);
	const before = readBoundState(home);

	assertUnknown(bindApi(home.path, ["--ref-base", "absent"]), "absent");
	assert.equal(readBoundState(home), before);
});

test("edge: refuses a repository whose folder is gone", async () => {
	using home = createBindable();
	await removePath(locateRemote(home.path, "api"));
	const before = readBoundState(home);

	const result = bindApi(home.path, ["--ref-base", "main"]);

	assertBindRefused(result, {
		code: "error.repository.address.unreachable",
		detail: { address: home.address },
		status: 1,
	});
	assert.equal(readBoundState(home), before);
});
