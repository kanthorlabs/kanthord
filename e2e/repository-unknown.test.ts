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

const assertRefused = (folder: string, params: FailureParams) => {
	const { code, detail } = params;
	const result = runAtHome(folder, [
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

test("refuses a name without a record", () => {
	using home = createHome();
	writeConfig(locateConfig(home.path), { version: 1 });
	const store = locateStore(home.path);
	writeText(
		locateRecord(store, "acme/api"),
		repositoryRecord.replaceAll("kanthorlabs/kanthord", "acme/api"),
	);

	assertRefused(home.path, {
		code: unknown,
		detail: { repository: "kanthorlabs/kanthord" },
	});
});

test("edge: refuses a broken record with its own code and detail", () => {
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
		using home = createHome();
		writeConfig(locateConfig(home.path), { version: 1 });
		const file = locateRecord(locateStore(home.path), "kanthorlabs/kanthord");
		writeText(file, text);
		const detail: Record<string, string> = { file };
		if (property !== undefined) detail.property = property;

		assertRefused(home.path, { code, detail });
	}
});

test("edge: does not know a name in an empty store or below a file", () => {
	using home = createHome();
	writeConfig(locateConfig(home.path), { version: 1 });
	const detail = { repository: "kanthorlabs/kanthord" };

	assertRefused(home.path, { code: unknown, detail });
	writeText(`${locateStore(home.path)}/repository/kanthorlabs`, "junk");
	assertRefused(home.path, { code: unknown, detail });
});

test("edge: refuses a store that is a file", () => {
	using home = createHome();
	const path = `${home.path}/store`;
	writeText(path, "");
	const store = pathToFileURL(path).href;
	writeConfig(locateConfig(home.path), { version: 1, store });

	assertRefused(home.path, {
		code: "error.store.connection.failed",
		detail: { store },
	});
});
