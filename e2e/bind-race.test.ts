import assert from "node:assert/strict";
import { test } from "node:test";
import {
	createBindable,
	projectName,
	readBoundState,
	startBind,
} from "./support/bind.ts";

type Named = { name: string };

test("stores each of 10 bindings that start at the same moment", async () => {
	await using home = await createBindable();
	const nameList = Array.from({ length: 10 }, (_, index) => `api-${index}`);

	const resultList = await Promise.all(
		nameList.map((name) =>
			startBind(home.path, [
				projectName,
				"repository",
				name,
				"local/api",
				"--ref-base=main",
			]),
		),
	);

	for (const { status, stderr } of resultList) {
		assert.equal(status, 0, stderr);
	}
	const { bindings } = JSON.parse(await readBoundState(home));
	const storedList = bindings.repository.map(({ name }: Named) => name);
	assert.deepEqual(storedList.sort(), nameList);
});
