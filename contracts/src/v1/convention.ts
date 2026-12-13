import { z } from "zod";
import { type KanthordError, throwAny } from "../error.ts";
import { isSnakeCase } from "../text.ts";
import { ConventionError } from "./error.ts";

type Node = Record<string, unknown>;

interface Column {
	name: string;
	node: Node;
}

interface Rule {
	reason: string;
	isBroken: (column: Column) => boolean;
}

const isNode = (value: unknown): value is Node =>
	typeof value === "object" && value !== null && !Array.isArray(value);

const childListOf = (node: Node): Node[] =>
	[
		node.items,
		node.prefixItems,
		node.additionalProperties,
		node.anyOf,
		node.oneOf,
		node.allOf,
	]
		.flat()
		.filter(isNode);

const columnListOf = (node: Node): Column[] => {
	const ownList = isNode(node.properties)
		? Object.entries(node.properties)
				.filter((entry): entry is [string, Node] => isNode(entry[1]))
				.map(([name, child]) => ({ name, node: child }))
		: [];
	return [
		...ownList,
		...ownList.flatMap((column) => columnListOf(column.node)),
		...childListOf(node).flatMap(columnListOf),
	];
};

const typeListOf = (node: Node): unknown[] => [
	node.type,
	...childListOf(node).flatMap(typeListOf),
];

const optionListOf = (node: Node): Node[] => [node.anyOf].flat().filter(isNode);

const isInteger = (node: Node): boolean => {
	const typeList = optionListOf(node).map((option) => option.type);
	return (
		node.type === "integer" ||
		(typeList.includes("integer") &&
			typeList.every((type) => type === "integer" || type === "null"))
	);
};

const isId = (column: Column): boolean =>
	column.name === "id" || column.name.endsWith("_id");

const isIntegerEnum = (column: Column): boolean =>
	Array.isArray(column.node.enum) &&
	column.node.enum.every((value) => Number.isInteger(value));

const ruleList: Rule[] = [
	{
		reason: "name.not_snake_case",
		isBroken: (column) => !isSnakeCase(column.name),
	},
	{
		reason: "column.boolean",
		isBroken: (column) => typeListOf(column.node).includes("boolean"),
	},
	{
		reason: "timestamp.not_integer",
		isBroken: (column) =>
			column.name.endsWith("_at") && !isInteger(column.node),
	},
	{
		reason: "id.malformed_pattern",
		isBroken: (column) =>
			isId(column) && typeof column.node.entity !== "string",
	},
	{
		reason: "status.not_integer_enum",
		isBroken: (column) => column.name === "status" && !isIntegerEnum(column),
	},
];

const errorListOf = (column: Column): KanthordError[] =>
	ruleList
		.filter((rule) => rule.isBroken(column))
		.slice(0, 1)
		.map(
			(rule) =>
				new ConventionError(`error.convention.${rule.reason}`, {
					detail: { column: column.name },
				}),
		);

const nodeOf = (schema: z.ZodType): Node => {
	try {
		return z.toJSONSchema(schema, { io: "input" });
	} catch (cause) {
		throw new ConventionError("error.convention.schema.unrepresentable", {
			cause,
			detail: { reason: cause instanceof Error ? cause.message : "" },
		});
	}
};

export const checkConvention = (schema: z.ZodType): void => {
	throwAny(
		columnListOf(nodeOf(z.parse(z.instanceof(z.ZodType), schema))).flatMap(
			errorListOf,
		),
		"error.convention.schema.invalid",
	);
};
