import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { z } from "zod";
import { conventionFaultListOf } from "./convention.ts";
import type { RecordDefinition } from "./record.ts";

const isRecordDefinition = (
	value: unknown,
): value is RecordDefinition<unknown> =>
	typeof value === "object" &&
	value !== null &&
	"entity" in value &&
	"schema" in value &&
	value.schema instanceof z.ZodType &&
	"sectionList" in value;

const moduleList = await Promise.all(
	readdirSync(import.meta.dirname)
		.filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts"))
		.map((name) => import(join(import.meta.dirname, name))),
);
const definitionList = moduleList
	.flatMap((module) => Object.values(module))
	.filter(isRecordDefinition);

test("every record definition is found", () => {
	assert.deepEqual(
		definitionList.map((definition) => definition.entity).sort(),
		["evidence", "execution", "task"],
	);
});

for (const definition of definitionList) {
	test(`${definition.entity} follows the naming and type rulings`, () => {
		assert.ok("id" in (z.toJSONSchema(definition.schema).properties ?? {}));
		assert.deepEqual(conventionFaultListOf(definition.schema), []);
	});
}

test("a schema that breaks each ruling is reported", () => {
	const Broken = z.strictObject({
		id: z.string(),
		task_id: z.string(),
		createdAt: z.int(),
		ended_at: z.string(),
		status: z.string(),
		archived: z.boolean(),
		detail: z.strictObject({ hasChild: z.string() }),
	});
	assert.deepEqual(conventionFaultListOf(Broken), [
		"id: The id has not the form <entity>_<ulid>.",
		"task_id: The id has not the form <entity>_<ulid>.",
		"createdAt: The name is not in snake_case.",
		"ended_at: The column ends with _at and is not an integer.",
		"status: The status is not an integer enum.",
		"archived: The column is a boolean.",
		"hasChild: The name is not in snake_case.",
	]);
});
