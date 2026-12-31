import assert from "node:assert/strict";
import {
	mkdir,
	mkdtemp,
	readdir,
	rename,
	rm,
	writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { open } from "./open.ts";
import {
	deleteResultList,
	notFound,
	type RecordFile,
	type StateFile,
	type Store,
	upsertResultList,
} from "./store.ts";

const parent = "project_a";

const nameState = (key: string): StateFile => ({
	kind: "task",
	key,
	file: "state",
});

const read = async (store: Store, recordFile: RecordFile) => {
	const found = await store.get(recordFile);
	assert.ok(found !== notFound);
	return found.version;
};

const fill = async (store: Store, key: string) => {
	const params = { ifVersion: "absent" };
	await store.upsert({ kind: "task", key, file: "record" }, "task\n", params);
	await store.upsert(nameState(key), "first\n", params);
	return read(store, nameState(key));
};

test("of 10 delete calls with one version that start together, exactly one deletes", async (context) => {
	const folder = await mkdtemp(join(tmpdir(), "kanthord-store-"));
	context.after(() => rm(folder, { recursive: true, force: true }));
	const store = open(pathToFileURL(folder).href);
	const key = `${parent}/task_a`;
	const version = await fill(store, key);

	const resultList = await Promise.all(
		Array.from({ length: 10 }, () =>
			store.delete(nameState(key), { ifVersion: version }),
		),
	);

	assert.deepEqual(resultList.toSorted(), [
		...Array<string>(9).fill("conflict"),
		"deleted",
	]);
	assert.deepEqual(
		await readdir(dirname(dirname(store.locate(nameState(key))))),
		[],
	);
});

test("edge: a delete and 10 upsert calls that start together all give a result", async (context) => {
	const folder = await mkdtemp(join(tmpdir(), "kanthord-store-"));
	context.after(() => rm(folder, { recursive: true, force: true }));
	const store = open(pathToFileURL(folder).href);

	for (let round = 0; round < 100; round += 1) {
		const key = `${parent}/task_${round}`;
		const params = { ifVersion: await fill(store, key) };

		const [deleteResult, ...upsertList] = await Promise.all([
			store.delete(nameState(key), params),
			...Array.from({ length: 10 }, (_, index) =>
				store.upsert(nameState(key), `text ${index}\n`, params),
			),
		]);

		assert.ok(deleteResultList.some((result) => result === deleteResult));
		assert.deepEqual(
			upsertList.filter(
				(upsertResult) =>
					!upsertResultList.some((result) => result === upsertResult),
			),
			[],
		);
		if (deleteResult === "deleted") {
			const taskFolder = dirname(store.locate(nameState(key)));
			const nameList = await readdir(dirname(taskFolder));
			const keyList = await store.list({ kind: "task", parent });
			assert.ok(!nameList.some((name) => name.startsWith(`task_${round}`)));
			assert.ok(!keyList.includes(key));
		}
	}
});

test("edge: a delete beside writes of the record and of an execution throws nothing", async (context) => {
	const folder = await mkdtemp(join(tmpdir(), "kanthord-store-"));
	context.after(() => rm(folder, { recursive: true, force: true }));
	const store = open(pathToFileURL(folder).href);

	for (let round = 0; round < 100; round += 1) {
		const key = `${parent}/task_${round}`;
		const version = await fill(store, key);
		const record: RecordFile = { kind: "task", key, file: "record" };
		const execution: RecordFile = {
			kind: "execution",
			key: `${key}/execution_a`,
			file: "state",
		};
		await store.upsert(execution, "first\n", { ifVersion: "absent" });
		const targetList = await Promise.all(
			[record, execution].map(async (recordFile) => ({
				recordFile,
				params: { ifVersion: await read(store, recordFile) },
			})),
		);

		const [deleteResult] = await Promise.all([
			store.delete(nameState(key), { ifVersion: version }),
			...Array.from({ length: 5 }, () => targetList)
				.flat()
				.map(({ recordFile, params }) =>
					store.upsert(recordFile, "second\n", params),
				),
		]);

		assert.equal(deleteResult, "deleted");
		assert.equal(await store.get(record), notFound);
		assert.equal(await store.get(execution), notFound);
	}
	assert.deepEqual(await readdir(join(folder, "project", parent, "task")), []);
});

test("edge: a write that waits for a lock of a folder that is gone gives conflict", async (context) => {
	const folder = await mkdtemp(join(tmpdir(), "kanthord-store-"));
	context.after(() => rm(folder, { recursive: true, force: true }));
	const store = open(pathToFileURL(folder).href);
	const stateFile = nameState(`${parent}/task_a`);
	const version = await fill(store, stateFile.key);
	const path = store.locate(stateFile);
	await writeFile(`${path}.lock`, "held");

	const resultList = Promise.all([
		store.upsert(stateFile, "second\n", { ifVersion: version }),
		store.delete(stateFile, { ifVersion: version }),
	]);
	await rename(dirname(path), join(folder, "gone"));

	assert.deepEqual(await resultList, ["conflict", "conflict"]);
});

test("edge: list does not give a folder whose name ends with .tmp", async (context) => {
	const folder = await mkdtemp(join(tmpdir(), "kanthord-store-"));
	context.after(() => rm(folder, { recursive: true, force: true }));
	const store = open(pathToFileURL(folder).href);
	const removedFolder = join(folder, "project", parent, "task", "task_a.x.tmp");
	await mkdir(removedFolder, { recursive: true });
	await writeFile(join(removedFolder, "record.md"), "task\n");

	assert.deepEqual(await store.list({ kind: "task", parent }), []);
});
