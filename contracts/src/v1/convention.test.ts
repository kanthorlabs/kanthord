import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { conventionFaultListOf } from "./convention.ts";
import { Evidence } from "./evidence.ts";
import { Execution } from "./execution.ts";
import { Task } from "./task.ts";

for (const [entity, schema] of Object.entries({ Task, Execution, Evidence })) {
	test(`${entity} follows the naming and type rulings`, () => {
		assert.ok("id" in (z.toJSONSchema(schema).properties ?? {}));
		assert.deepEqual(conventionFaultListOf(schema), []);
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
