import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { z } from "zod";
import { errorListOf } from "../error.ts";
import { checkConvention } from "./convention.ts";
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

const codeListOf = (schema: z.ZodType): string[] => {
	try {
		checkConvention(schema);
		return [];
	} catch (error) {
		return errorListOf(error).map(
			(item) => `${item.code} ${item.detail.column}`,
		);
	}
};

const moduleList = await Promise.all(
	readdirSync(import.meta.dirname)
		.filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts"))
		.map((name) => import(join(import.meta.dirname, name))),
);
const definitionList = moduleList
	.flatMap((module) => Object.values(module))
	.filter(isRecordDefinition);

test("happy case: every record definition follows the naming and type rulings", () => {
	assert.deepEqual(
		definitionList.map((definition) => definition.entity).sort(),
		["evidence", "execution", "task"],
	);
	for (const definition of definitionList) {
		assert.ok(
			"id" in (z.toJSONSchema(definition.schema).properties ?? {}),
			definition.entity,
		);
		assert.deepEqual(codeListOf(definition.schema), [], definition.entity);
	}
});

test("edge case: a schema that breaks each ruling is reported", () => {
	const Broken = z.strictObject({
		id: z.string(),
		task_id: z.string(),
		createdAt: z.int(),
		ended_at: z.string(),
		status: z.string(),
		archived: z.boolean(),
		detail: z.strictObject({ hasChild: z.string() }),
	});
	assert.deepEqual(codeListOf(Broken), [
		"error.convention.id.malformed_pattern id",
		"error.convention.id.malformed_pattern task_id",
		"error.convention.name.not_snake_case createdAt",
		"error.convention.timestamp.not_integer ended_at",
		"error.convention.status.not_integer_enum status",
		"error.convention.column.boolean archived",
		"error.convention.name.not_snake_case hasChild",
	]);
});

test("edge case: the check looks inside a tuple, accepts a time that can be null, and reports a type that no JSON schema holds", () => {
	assert.deepEqual(
		codeListOf(z.strictObject({ pair: z.tuple([z.boolean(), z.string()]) })),
		["error.convention.column.boolean pair"],
	);
	assert.deepEqual(
		codeListOf(z.strictObject({ ended_at: z.int().nullable() })),
		[],
	);
	assert.deepEqual(
		codeListOf(z.strictObject({ ended_at: z.int().optional() })),
		[],
	);
	assert.deepEqual(codeListOf(z.strictObject({ created_at: z.date() })), [
		"error.convention.schema.unrepresentable undefined",
	]);
});
