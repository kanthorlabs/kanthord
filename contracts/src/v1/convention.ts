import { z } from "zod";

type Node = Record<string, unknown>;

interface Column {
	name: string;
	node: Node;
}

const snakeCasePattern = /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/;
const ulidPattern = "[0-7][0-9A-HJKMNP-TV-Z]{25}";

const isNode = (value: unknown): value is Node =>
	typeof value === "object" && value !== null && !Array.isArray(value);

const childListOf = (node: Node): Node[] =>
	[node.items, node.additionalProperties, node.anyOf, node.oneOf, node.allOf]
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

const faultOf = (column: Column): string | undefined => {
	const isId = column.name === "id" || column.name.endsWith("_id");
	if (!snakeCasePattern.test(column.name)) {
		return `${column.name}: The name is not in snake_case.`;
	}
	if (typeListOf(column.node).includes("boolean")) {
		return `${column.name}: The column is a boolean.`;
	}
	if (column.name.endsWith("_at") && column.node.type !== "integer") {
		return `${column.name}: The column ends with _at and is not an integer.`;
	}
	if (isId && !String(column.node.pattern).includes(ulidPattern)) {
		return `${column.name}: The id has not the form <entity>_<ulid>.`;
	}
	const isIntegerEnum =
		Array.isArray(column.node.enum) &&
		column.node.enum.every((value) => Number.isInteger(value));
	if (column.name === "status" && !isIntegerEnum) {
		return `${column.name}: The status is not an integer enum.`;
	}
	return undefined;
};

export const conventionFaultListOf = (schema: z.ZodType): string[] =>
	columnListOf(z.toJSONSchema(schema))
		.map(faultOf)
		.filter((fault) => fault !== undefined);
