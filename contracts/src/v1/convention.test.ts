import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { z } from "zod";
import { errorListOf } from "../error.ts";
import { checkConvention } from "./convention.ts";
import type { ColumnFileDefinition } from "./record.ts";

const isColumnFileDefinition = (
	value: unknown,
): value is ColumnFileDefinition<unknown> =>
	typeof value === "object" &&
	value !== null &&
	"entity" in value &&
	typeof value.entity === "string" &&
	"schema" in value &&
	value.schema instanceof z.ZodType;

const columnListOf = (definition: ColumnFileDefinition<unknown>): string[] =>
	Object.keys(
		z.toJSONSchema(definition.schema, { io: "input" }).properties ?? {},
	);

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
	.filter(isColumnFileDefinition);
const tableList = ["evidence", "execution", "task"];
const recordDefinitionList = definitionList.filter(
	(definition) => "sectionList" in definition,
);
const runtimeDefinitionList = definitionList.filter(
	(definition) => !("sectionList" in definition),
);

test("happy case: every record definition and every runtime definition follows the naming and type rulings", () => {
	assert.deepEqual(
		recordDefinitionList.map((definition) => definition.entity).sort(),
		["evidence", "execution", "output", "task"],
	);
	assert.deepEqual(
		runtimeDefinitionList.map((definition) => [
			definition.entity,
			columnListOf(definition),
		]),
		[["task", ["status", "worker_id", "visible_at", "message"]]],
	);
	for (const definition of recordDefinitionList) {
		assert.equal(
			columnListOf(definition).includes("id"),
			tableList.includes(definition.entity),
			definition.entity,
		);
		assert.ok(!columnListOf(definition).includes("status"), definition.entity);
	}
	for (const definition of definitionList) {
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
