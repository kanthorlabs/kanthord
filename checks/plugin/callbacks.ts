import {
	type AnyJsAstNode,
	ast,
	defineRule,
	type JsAstNode,
	nodeKinds,
	registerDiagnostic,
	type SemanticModel,
} from "@biomejs/runtime/plugin";
import { functionKindSet } from "./function-kind.ts";
import { findDeclaration, wrapperKindSet } from "./syntax.ts";
import { isZod } from "./zod.ts";

type Search = { sought: "function" | "import"; model: SemanticModel };

const functionTypeKindSet = nodeKinds(
	"TS_CALL_SIGNATURE_TYPE_MEMBER",
	"TS_CONSTRUCTOR_TYPE",
	"TS_CONSTRUCT_SIGNATURE_TYPE_MEMBER",
	"TS_FUNCTION_TYPE",
	"TS_METHOD_SIGNATURE_TYPE_MEMBER",
);

const valueQueryKindSet = nodeKinds("TS_IMPORT_TYPE", "TS_TYPEOF_TYPE");

const partKindSet = functionTypeKindSet
	.union(valueQueryKindSet)
	.union(nodeKinds("TS_REFERENCE_TYPE"));

const bindingKindSet = nodeKinds(
	"JS_IDENTIFIER_BINDING",
	"TS_IDENTIFIER_BINDING",
);

const writtenExportKindSet = nodeKinds(
	"JS_EXPORT_DEFAULT_DECLARATION_CLAUSE",
	"TS_EXPORT_DECLARE_CLAUSE",
);

const derivedTypeList = [
	"ConstructorParameters",
	"InstanceType",
	"Parameters",
	"ReturnType",
];

const isHiding = (node: AnyJsAstNode) => {
	if (node.kind === "TS_TYPE_OPERATOR_TYPE") {
		return node.operatorToken === "keyof";
	}
	if (node.kind !== "TS_REFERENCE_TYPE") return false;
	return (
		node.name?.kind === "JS_REFERENCE_IDENTIFIER" &&
		derivedTypeList.includes(node.name.valueToken ?? "")
	);
};

const isIndexOrInference = (node: AnyJsAstNode, model: SemanticModel) => {
	if (node.kind === "TS_INDEXED_ACCESS_TYPE") return true;
	if (node.kind !== "TS_REFERENCE_TYPE") return false;
	if (node.name?.kind !== "TS_QUALIFIED_NAME") return false;
	return (
		node.name.right?.text === "infer" &&
		isZod(findDeclaration(node.name.left, model))
	);
};

const isSkipped = (part: AnyJsAstNode, search: Search) => {
	const ancestorList = part.ancestors();
	if (ancestorList.some(isHiding)) return true;
	return (
		search.sought === "import" &&
		valueQueryKindSet.has(part) &&
		ancestorList.some((ancestor) => isIndexOrInference(ancestor, search.model))
	);
};

const listPart = (node: JsAstNode, search: Search) => [
	node as AnyJsAstNode,
	...node.descendants(partKindSet).filter((part) => !isSkipped(part, search)),
];

const isInterfaceMethod = (part: AnyJsAstNode) =>
	part.kind === "TS_METHOD_SIGNATURE_TYPE_MEMBER" &&
	part.parent?.parent?.kind === "TS_INTERFACE_DECLARATION";

const isFunction = (part: AnyJsAstNode, model: SemanticModel) => {
	if (isInterfaceMethod(part)) return false;
	if (functionKindSet.has(part) || functionTypeKindSet.has(part)) return true;
	if (part.kind !== "TS_REFERENCE_TYPE") return false;
	return (
		part.name?.kind === "JS_REFERENCE_IDENTIFIER" &&
		part.name.valueToken === "Function" &&
		findDeclaration(part.name, model) === undefined
	);
};

const readInner = (node: AnyJsAstNode) => {
	if (wrapperKindSet.has(node)) return node.expression;
	switch (node.kind) {
		case "JS_COMPUTED_MEMBER_EXPRESSION":
		case "JS_STATIC_MEMBER_EXPRESSION":
			return node.object;
		case "JS_IDENTIFIER_EXPRESSION":
			return node.name;
		case "TS_QUALIFIED_NAME":
			return node.left;
		case "TS_TYPEOF_TYPE":
			return node.expressionName;
		default:
			return undefined;
	}
};

const isImportedValue = (part: AnyJsAstNode, model: SemanticModel) => {
	if (part.kind === "TS_IMPORT_TYPE") return part.typeofToken !== undefined;
	let root = part;
	let inner = readInner(root);
	while (inner !== undefined) {
		root = inner;
		inner = readInner(root);
	}
	return root.kind === "JS_REFERENCE_IDENTIFIER" && model.isImported(root);
};

const listAnnotation = (
	declaration: AnyJsAstNode | JsAstNode | undefined,
): readonly (JsAstNode | undefined)[] => {
	const owner = declaration as AnyJsAstNode | undefined;
	switch (owner?.kind) {
		case "TS_TYPE_ALIAS_DECLARATION":
			return [owner.ty];
		case "TS_INTERFACE_DECLARATION":
			return [owner];
		case "TS_TYPE_PARAMETER":
			return [owner.constraint?.ty];
		case "JS_VARIABLE_DECLARATOR":
			return [owner.variableAnnotation ?? owner.initializer?.expression];
		case "JS_FORMAL_PARAMETER":
			return [owner.typeAnnotation];
		case "JS_FUNCTION_DECLARATION":
			return [owner];
		case "JS_CLASS_DECLARATION":
		case "JS_CLASS_EXPORT_DEFAULT_DECLARATION":
			return owner.members.map((member) =>
				"propertyAnnotation" in member ? member.propertyAnnotation : undefined,
			);
		default:
			return [];
	}
};

const listNext = (part: AnyJsAstNode, model: SemanticModel) => {
	switch (part.kind) {
		case "TS_REFERENCE_TYPE":
		case "JS_IDENTIFIER_EXPRESSION":
			return listAnnotation(findDeclaration(part.name, model)?.parent);
		case "TS_TYPEOF_TYPE":
			return listAnnotation(
				findDeclaration(part.expressionName, model)?.parent,
			);
		default:
			return [];
	}
};

const canReach = (
	startList: readonly (JsAstNode | undefined)[],
	search: Search,
) => {
	const isSought = search.sought === "function" ? isFunction : isImportedValue;
	const queue = startList.filter((node) => node !== undefined);
	const seenSet = new Set<string>();
	for (const node of queue) {
		const partList = listPart(node, search);
		if (partList.some((part) => isSought(part, search.model))) return true;
		const nextList = partList
			.flatMap((part) => listNext(part, search.model))
			.filter((next) => next !== undefined)
			.filter((next) => !seenSet.has(next.text));
		nextList.forEach((next) => {
			seenSet.add(next.text);
		});
		queue.push(...nextList);
	}
	return false;
};

const soughtList = ["function", "import"] as const;

const findReached = (
	startList: readonly (JsAstNode | undefined)[],
	model: SemanticModel,
) => soughtList.find((sought) => canReach(startList, { sought, model }));

const importMessage =
	"callbacks: do not reach an imported value from a parameter or an exported type, because the check cannot see what it is. Write the type, or import a type.";

const parameterMessageBySought = {
	function:
		"callbacks: do not take a function as a parameter or inside one. Take data, or let the caller call the function.",
	import: importMessage,
};

const typeMessageBySought = {
	function:
		"callbacks: do not export a type that holds a function. Hold data in it, or do not export it.",
	import: importMessage,
};

export const callbackParameter = defineRule({
	query: ast("JS_FORMAL_PARAMETER", "JS_REST_PARAMETER", { semantic: true }),
	run(node, context) {
		const fallback =
			node.kind === "JS_FORMAL_PARAMETER"
				? node.initializer?.expression
				: undefined;
		const sought = findReached([node.typeAnnotation, fallback], context.model);
		if (sought === undefined) return;
		registerDiagnostic(node, "error", parameterMessageBySought[sought]);
	},
});

export const callbackType = defineRule({
	query: ast(
		"JS_CLASS_DECLARATION",
		"JS_CLASS_EXPORT_DEFAULT_DECLARATION",
		"TS_INTERFACE_DECLARATION",
		"TS_TYPE_ALIAS_DECLARATION",
		{ semantic: true },
	),
	run(node, context) {
		const name =
			node.kind === "TS_TYPE_ALIAS_DECLARATION"
				? node.bindingIdentifier
				: node.id;
		const isExported =
			writtenExportKindSet.has(node.parent) ||
			(bindingKindSet.has(name) && context.model.isExported(name));
		if (!isExported) return;
		const sought = findReached(listAnnotation(node), context.model);
		if (sought === undefined) return;
		registerDiagnostic(node, "error", typeMessageBySought[sought]);
	},
});
