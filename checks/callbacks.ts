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
import { findDeclaration } from "./syntax.ts";

const functionTypeKindSet = nodeKinds(
	"TS_CALL_SIGNATURE_TYPE_MEMBER",
	"TS_CONSTRUCTOR_TYPE",
	"TS_CONSTRUCT_SIGNATURE_TYPE_MEMBER",
	"TS_FUNCTION_TYPE",
	"TS_METHOD_SIGNATURE_TYPE_MEMBER",
);

const partKindSet = functionTypeKindSet.union(
	nodeKinds("TS_REFERENCE_TYPE", "TS_TYPEOF_TYPE"),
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

const listPart = (node: JsAstNode) => [
	node as AnyJsAstNode,
	...node
		.descendants(partKindSet)
		.filter((part) => !part.ancestors().some(isHiding)),
];

const isFunction = (part: AnyJsAstNode, model: SemanticModel) => {
	if (functionKindSet.has(part) || functionTypeKindSet.has(part)) return true;
	if (part.kind !== "TS_REFERENCE_TYPE") return false;
	return (
		part.name?.kind === "JS_REFERENCE_IDENTIFIER" &&
		part.name.valueToken === "Function" &&
		findDeclaration(part.name, model) === undefined
	);
};

const listDeclared = (
	binding: AnyJsAstNode | undefined,
): readonly (JsAstNode | undefined)[] => {
	const owner = binding?.parent;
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
			return owner.members.map((member) =>
				member.kind === "JS_PROPERTY_CLASS_MEMBER"
					? member.propertyAnnotation
					: undefined,
			);
		default:
			return [];
	}
};

const listNext = (part: AnyJsAstNode, model: SemanticModel) => {
	switch (part.kind) {
		case "TS_REFERENCE_TYPE":
		case "JS_IDENTIFIER_EXPRESSION":
			return listDeclared(findDeclaration(part.name, model));
		case "TS_TYPEOF_TYPE":
			return listDeclared(findDeclaration(part.expressionName, model));
		default:
			return [];
	}
};

const canReachFunction = (
	startList: readonly (JsAstNode | undefined)[],
	model: SemanticModel,
) => {
	const queue = startList.filter((node) => node !== undefined);
	const seenSet = new Set<string>();
	for (const node of queue) {
		const partList = listPart(node);
		if (partList.some((part) => isFunction(part, model))) return true;
		const nextList = partList
			.flatMap((part) => listNext(part, model))
			.filter((next) => next !== undefined)
			.filter((next) => !seenSet.has(next.text));
		nextList.forEach((next) => {
			seenSet.add(next.text);
		});
		queue.push(...nextList);
	}
	return false;
};

export const callbackParameter = defineRule({
	query: ast("JS_FORMAL_PARAMETER", "JS_REST_PARAMETER", { semantic: true }),
	run(node, context) {
		const fallback =
			node.kind === "JS_FORMAL_PARAMETER"
				? node.initializer?.expression
				: undefined;
		if (!canReachFunction([node.typeAnnotation, fallback], context.model))
			return;
		registerDiagnostic(
			node,
			"error",
			"callbacks: do not take a function as a parameter or inside one. Take data, or let the caller call the function.",
		);
	},
});
