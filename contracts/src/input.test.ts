import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { KanthordError } from "./error.ts";
import { hasText } from "./text.ts";
import { issuePathOf } from "./v1/client.ts";
import { matchSelector } from "./v1/label.ts";
import { taskDirectoryOf } from "./v1/layout.ts";
import {
	coderOutputDefinition,
	FileOutputSource,
	OutputErrorCode,
} from "./v1/output.ts";
import { readRuntime, writeRuntime } from "./v1/runtime.ts";
import { TaskStatus } from "./v1/task.ts";

type Callable = (...argumentList: unknown[]) => unknown;

interface Door {
	key: string;
	value: Callable;
}

const sourceRoot = import.meta.dirname;
const sourceEnding = ".ts";
const testEnding = ".test.ts";
const entryFile = "command.ts";
const classStart = "class";
const zodRefusal = "ZodError";
const rethrown = "rethrows its input";
const wrongValueList: unknown[] = [Symbol("wrong"), null];

const answerByDoor = new Map([
	["error.ts:errorListOf", rethrown],
	["v1/label.ts:matchSelector", "returns false"],
	["v1/status.ts:isReachable", "returns false"],
	["v1/record.ts:forbiddenKeyPathListOf", "returns []"],
	["v1/outcome.ts:outcomeOf", "error.outcome.record.invalid"],
	["v1/runtime.ts:readRuntime", "error.task.runtime.malformed"],
	["v1/runtime.ts:writeRuntime", "error.task.runtime.invalid"],
	["v1/status.ts:lastExecutionOf", "error.task.outcome.invalid"],
	["v1/status.ts:moveStatus", "error.task.move.invalid"],
]);

const isDoorFile = (file: string): boolean =>
	file.endsWith(sourceEnding) &&
	!file.endsWith(testEnding) &&
	file !== entryFile;

const isCallable = (value: unknown): value is Callable =>
	typeof value === "function";

const isClass = (value: Callable): boolean =>
	Function.prototype.toString.call(value).startsWith(classStart);

const importOf = async (file: string): Promise<Record<string, unknown>> =>
	import(pathToFileURL(join(sourceRoot, file)).href);

const doorListOf = async (): Promise<Door[]> => {
	const fileList = (await readdir(sourceRoot, { recursive: true }))
		.filter(isDoorFile)
		.sort();
	const moduleList = await Promise.all(fileList.map(importOf));
	return moduleList.flatMap((moduleValue, position) =>
		Object.entries(moduleValue).flatMap(([name, value]) =>
			isCallable(value) && value.length > 0
				? [{ key: `${fileList[position]}:${name}`, value }]
				: [],
		),
	);
};

const refusalOf = (error: unknown, wrong: unknown): string => {
	if (error === wrong) {
		return rethrown;
	}
	if (error instanceof z.ZodError) {
		return zodRefusal;
	}
	if (error instanceof KanthordError) {
		return error.code;
	}
	if (error instanceof AggregateError) {
		return error.message;
	}
	return `throws ${String(error)}`;
};

const outcomeOf = async (door: Door, wrong: unknown): Promise<string> => {
	const argumentList = Array.from({ length: door.value.length }, () => wrong);
	try {
		const value = isClass(door.value)
			? Reflect.construct(door.value, argumentList)
			: await Reflect.apply(door.value, undefined, argumentList);
		return `returns ${JSON.stringify(value)}`;
	} catch (error) {
		return refusalOf(error, wrong);
	}
};

const lineOf = async (door: Door, wrong: unknown): Promise<string> =>
	`${door.key} ${await outcomeOf(door, wrong)}`;

const codeOf = (error: unknown): string =>
	error instanceof KanthordError ? error.code : String(error);

test("happy case: a door that gets each parameter of the right type returns its value", () => {
	assert.equal(hasText("text"), true);
	assert.equal(taskDirectoryOf("task_one"), "task/task_one");
	assert.deepEqual(issuePathOf(undefined), []);
	assert.equal(matchSelector({ worker: "coder" }, { worker: "coder" }), true);
	const runtime = { status: TaskStatus.available, message: [] };
	assert.deepEqual(readRuntime(writeRuntime(runtime)), runtime);
});

test("edge case: every exported function and class of the contracts refuses a parameter of the wrong type with a ZodError, or with the code or the answer that its contract names", async () => {
	const doorList = await doorListOf();
	const keySet = new Set(doorList.map((door) => door.key));
	assert.deepEqual(
		[...answerByDoor.keys()].filter((key) => !keySet.has(key)),
		[],
	);
	for (const wrong of wrongValueList) {
		assert.deepEqual(
			await Promise.all(doorList.map((door) => lineOf(door, wrong))),
			doorList.map(
				(door) => `${door.key} ${answerByDoor.get(door.key) ?? zodRefusal}`,
			),
		);
	}
});

test("edge case: the output source refuses a location that is no text with error.output.file.malformed_pathname", async () => {
	const source = new FileOutputSource(coderOutputDefinition, sourceRoot);
	for (const location of [...wrongValueList, 1, ["output.md"]]) {
		await assert.rejects(
			source.read(location as string),
			(error) => codeOf(error) === OutputErrorCode.fileMalformedPathname,
		);
		await assert.rejects(
			source.check(location as string),
			(error) => codeOf(error) === OutputErrorCode.fileMalformedPathname,
		);
	}
});
