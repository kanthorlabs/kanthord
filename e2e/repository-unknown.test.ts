import assert from "node:assert/strict";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import {
	createHome,
	locateConfig,
	locateRecord,
	locateStore,
	repositoryRecord,
	runAtHome,
	writeConfig,
	writeText,
} from "./support/home.ts";

type FailureParams = { code: string; detail: Record<string, string> };

const unknown = "error.store.repository.unknown";

const assertRefused = async (folder: string, params: FailureParams) => {
	const { code, detail } = params;
	const result = await runAtHome(folder, [
		"--json",
		"repository",
		"get",
		"kanthorlabs/kanthord",
	]);
	assert.equal(result.status, 1, result.stderr);
	assert.equal(result.stdout, "");
	const failure = JSON.parse(result.stderr);
	assert.equal(failure.code, code, result.stderr);
	assert.deepEqual(failure.detail, detail, result.stderr);
};

test("refuses a name without a record", async () => {
	await using home = await createHome();
	await writeConfig(locateConfig(home.path), { version: 1 });
	const store = locateStore(home.path);
	await writeText(
		locateRecord(store, "acme/api"),
		repositoryRecord.replaceAll("kanthorlabs/kanthord", "acme/api"),
	);

	await assertRefused(home.path, {
		code: unknown,
		detail: { repository: "kanthorlabs/kanthord" },
	});
});

test("edge: refuses a broken record with its own code and detail", async () => {
	const caseList = [
		{
			text: "name: kanthorlabs/kanthord\n",
			code: "error.repository.record.unreadable",
			property: undefined,
		},
		{
			text: repositoryRecord.replace("platform: github", "platform: gitlab"),
			code: "error.repository.record.invalid",
			property: "platform",
		},
		{
			text: repositoryRecord.replace("kanthorlabs/kanthord", "acme/other"),
			code: "error.repository.record.invalid",
			property: "name",
		},
	];
	for (const { text, code, property } of caseList) {
		await using home = await createHome();
		await writeConfig(locateConfig(home.path), { version: 1 });
		const file = locateRecord(locateStore(home.path), "kanthorlabs/kanthord");
		await writeText(file, text);
		const detail: Record<string, string> = { file };
		if (property !== undefined) detail.property = property;

		await assertRefused(home.path, { code, detail });
	}
});

test("edge: does not know a name in an empty store or below a file", async () => {
	await using home = await createHome();
	await writeConfig(locateConfig(home.path), { version: 1 });
	const detail = { repository: "kanthorlabs/kanthord" };

	await assertRefused(home.path, { code: unknown, detail });
	await writeText(`${locateStore(home.path)}/repository/kanthorlabs`, "junk");
	await assertRefused(home.path, { code: unknown, detail });
});

test("edge: refuses a store that is a file", async () => {
	await using home = await createHome();
	const path = `${home.path}/store`;
	await writeText(path, "");
	const store = pathToFileURL(path).href;
	await writeConfig(locateConfig(home.path), { version: 1, store });

	await assertRefused(home.path, {
		code: "error.store.connection.failed",
		detail: { store },
	});
});
