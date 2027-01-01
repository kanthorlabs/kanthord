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

const assertUnknown = (
	result: Awaited<ReturnType<typeof bindApi>>,
	branch: string,
) => {
	assertBindRefused(result, {
		code: "error.repository.branch.unknown",
		detail: { repository: "local/api", branch },
		status: 1,
	});
};

test("refuses a --ref-base that the repository does not have", async () => {
	await using home = await createBindable();
	const before = await readBoundState(home);

	const result = await bindApi(home.path, ["--ref-base", "absent"]);

	assertUnknown(result, "absent");
	assert.equal(await readBoundState(home), before);
});

test("edge: refuses a branch that is only the end of a ref", async () => {
	await using home = await createBindable();
	const folder = locateRemote(home.path, "api");
	await addBranch(folder, "refs/heads/next");
	await addBranch(folder, "work/last");
	const before = await readBoundState(home);

	for (const branch of ["next", "last"]) {
		assertUnknown(await bindApi(home.path, ["--ref-base", branch]), branch);
	}
	assert.equal(await readBoundState(home), before);
});

test("edge: refuses another branch for a binding that exists", async () => {
	await using home = await createBindable();
	const bound = await bindApi(home.path, ["--ref-base", "main"]);
	assert.equal(bound.status, 0, bound.stderr);
	const before = await readBoundState(home);

	assertUnknown(await bindApi(home.path, ["--ref-base", "absent"]), "absent");
	assert.equal(await readBoundState(home), before);
});

test("edge: refuses a repository whose folder is gone", async () => {
	await using home = await createBindable();
	await removePath(locateRemote(home.path, "api"));
	const before = await readBoundState(home);

	const result = await bindApi(home.path, ["--ref-base", "main"]);

	assertBindRefused(result, {
		code: "error.repository.address.unreachable",
		detail: { address: home.address },
		status: 1,
	});
	assert.equal(await readBoundState(home), before);
});
