import assert from "node:assert/strict";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import {
	createHome,
	locateConfig,
	locateRecord,
	locateStore,
	readLineList,
	repositoryRecord,
	runAtHome,
	writeConfig,
	writeText,
} from "./support/home.ts";

type BrokenParams = { text: string; code: string; property?: string };

const unreadable = "error.repository.record.unreadable";
const invalid = "error.repository.record.invalid";

const validRecord = repositoryRecord.replaceAll(
	"kanthorlabs/kanthord",
	"acme/api",
);

const assertBroken = async ({ text, code, property }: BrokenParams) => {
	await using home = await createHome();
	await writeConfig(locateConfig(home.path), { version: 1 });
	const store = locateStore(home.path);
	await writeText(locateRecord(store, "acme/api"), validRecord);
	const file = locateRecord(store, "kanthorlabs/kanthord");
	await writeText(file, text);

	const result = await runAtHome(home.path, ["--json", "repository", "list"]);

	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	const [valid, broken, ...otherList] = readLineList(result.stdout);
	assert.deepEqual(otherList, []);
	assert.equal(valid.name, "acme/api");
	assert.deepEqual(Object.keys(broken), ["error"]);
	assert.deepEqual(Object.keys(broken.error), ["code", "message", "detail"]);
	assert.equal(broken.error.code, code, result.stdout);
	const detail = property === undefined ? { file } : { file, property };
	assert.deepEqual(broken.error.detail, detail, result.stdout);
};

test("prints a record without frontmatter as a line next to a valid one", async () => {
	await assertBroken({
		text: "name: kanthorlabs/kanthord\n",
		code: unreadable,
	});
});

test("edge: cannot read a record with a key that comes twice", async () => {
	const text = repositoryRecord.replace(
		"version: 1\n",
		"version: 1\nversion: 1\n",
	);
	await assertBroken({ text, code: unreadable });
});

test("edge: cannot read a record with text below its frontmatter", async () => {
	await assertBroken({ text: `${repositoryRecord}Notes\n`, code: unreadable });
});

test("edge: cannot read a record with YAML that the parser refuses or warns of", async () => {
	for (const text of [
		repositoryRecord.replace("version: 1", "version: !number 1"),
		repositoryRecord.replace("version: 1", "version: *absent"),
		repositoryRecord.replace("version: 1", 'version: "1'),
		"---\n---\n",
		"---\n- version\n---\n",
		repositoryRecord.replaceAll("\n", "\r\n"),
	]) {
		await assertBroken({ text, code: unreadable });
	}
});

test("edge: names the property that is wrong", async () => {
	const caseList = [
		{ from: "platform: github", to: "platform: gitlab", property: "platform" },
		{ from: "version: 1", to: 'version: "1"', property: "version" },
		{
			from: "name: kanthorlabs/kanthord",
			to: "name: acme/other",
			property: "name",
		},
		{ from: "name: kanthorlabs/kanthord", to: "name: a", property: "name" },
		{
			from: "address: git@github.com:kanthorlabs/kanthord.git\n",
			to: "",
			property: "address",
		},
		{
			from: "version: 1",
			to: "version: 1\ncolour: red",
			property: "colour",
		},
	];
	for (const { from, to, property } of caseList) {
		const text = repositoryRecord.replace(from, to);
		await assertBroken({ text, code: invalid, property });
	}
});

test("edge: skips a file in the folder of the repositories", async () => {
	await using home = await createHome();
	await writeConfig(locateConfig(home.path), { version: 1 });
	const store = locateStore(home.path);
	await writeText(locateRecord(store, "acme/api"), validRecord);
	await writeText(`${store}/repository/.DS_Store`, "junk");
	await writeText(`${store}/repository/acme/.DS_Store`, "junk");

	const result = await runAtHome(home.path, ["--json", "repository", "list"]);

	assert.equal(result.status, 0, result.stderr);
	const nameList = readLineList(result.stdout).map((record) => record.name);
	assert.deepEqual(nameList, ["acme/api"]);
});

test("edge: refuses a store that is a file", async () => {
	await using home = await createHome();
	const path = `${home.path}/store`;
	await writeText(path, "");
	const store = pathToFileURL(path).href;
	await writeConfig(locateConfig(home.path), { version: 1, store });

	const result = await runAtHome(home.path, ["--json", "repository", "list"]);

	assert.equal(result.status, 1, result.stderr);
	assert.equal(result.stdout, "");
	const failure = JSON.parse(result.stderr);
	assert.equal(failure.code, "error.store.connection.failed");
	assert.deepEqual(failure.detail, { store });
});
