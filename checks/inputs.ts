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

const exportKindSet = nodeKinds("JS_EXPORT");

const classMemberKindSet = nodeKinds(
	"JS_CONSTRUCTOR_CLASS_MEMBER",
	"JS_METHOD_CLASS_MEMBER",
	"JS_PROPERTY_CLASS_MEMBER",
	"JS_SETTER_CLASS_MEMBER",
);

const referenceKindSet = nodeKinds(
	"JS_IDENTIFIER_ASSIGNMENT",
	"JS_REFERENCE_IDENTIFIER",
);

const typeUseKindSet = nodeKinds(
	"TS_ASSERTS_RETURN_TYPE",
	"TS_PREDICATE_RETURN_TYPE",
	"TS_TYPEOF_TYPE",
);

const holderKindSet = wrapperKindSet.union(
	nodeKinds(
		"JS_ARRAY_ELEMENT_LIST",
		"JS_ARRAY_EXPRESSION",
		"JS_IDENTIFIER_EXPRESSION",
		"JS_OBJECT_EXPRESSION",
		"JS_OBJECT_MEMBER_LIST",
		"JS_PROPERTY_OBJECT_MEMBER",
		"JS_SHORTHAND_PROPERTY_OBJECT_MEMBER",
	),
);

const validatorList = ["parse", "safeParse"];
const hiddenList = ["private", "protected"];

const isPublic = (member: AnyJsAstNode) =>
	classMemberKindSet.has(member) &&
	member.name?.kind !== "JS_PRIVATE_CLASS_MEMBER_NAME" &&
	!member.modifiers.some((modifier) => hiddenList.includes(modifier.text));

const listFrozen = (node: AnyJsAstNode) =>
	node.kind === "JS_CALL_EXPRESSION" && node.callee?.text === "Object.freeze"
		? (node.arguments?.args ?? [])
		: [];

const listExported = (
	node: AnyJsAstNode,
	model: SemanticModel,
): readonly (AnyJsAstNode | undefined)[] => {
	if (wrapperKindSet.has(node)) return [node.expression];
	switch (node.kind) {
		case "JS_EXPORT":
			return [node.exportClause];
		case "JS_VARIABLE_DECLARATION_CLAUSE":
			return node.declaration?.declarators ?? [];
		case "JS_VARIABLE_DECLARATOR":
			return [node.initializer?.expression];
		case "JS_PROPERTY_CLASS_MEMBER":
			return [node.value?.expression];
		case "JS_EXPORT_DEFAULT_DECLARATION_CLAUSE":
			return [node.declaration];
		case "JS_EXPORT_DEFAULT_EXPRESSION_CLAUSE":
			return [node.expression];
		case "JS_EXPORT_NAMED_CLAUSE":
			return node.specifiers;
		case "JS_EXPORT_NAMED_SPECIFIER":
			return [node.localName];
		case "JS_EXPORT_NAMED_SHORTHAND_SPECIFIER":
		case "JS_SHORTHAND_PROPERTY_OBJECT_MEMBER":
		case "JS_IDENTIFIER_EXPRESSION":
			return [node.name];
		case "JS_REFERENCE_IDENTIFIER":
			return [findDeclaration(node, model)?.parent];
		case "JS_OBJECT_EXPRESSION":
			return node.members;
		case "JS_PROPERTY_OBJECT_MEMBER":
			return [node.value];
		case "JS_ARRAY_EXPRESSION":
			return node.elements;
		case "JS_CONDITIONAL_EXPRESSION":
			return [node.consequent, node.alternate];
		case "JS_LOGICAL_EXPRESSION":
			return [node.left, node.right];
		default:
			return listFrozen(node);
	}
};

const listParameter = (node: AnyJsAstNode) => {
	switch (node.kind) {
		case "JS_CONSTRUCTOR_CLASS_MEMBER":
			return node.parameters?.parameters ?? [];
		case "JS_SETTER_CLASS_MEMBER":
		case "JS_SETTER_OBJECT_MEMBER":
			return [node.parameter];
		case "JS_ARROW_FUNCTION_EXPRESSION":
			return node.parameters?.kind === "JS_PARAMETERS"
				? node.parameters.items
				: [node.parameters];
		case "JS_FUNCTION_DECLARATION":
		case "JS_FUNCTION_EXPORT_DEFAULT_DECLARATION":
		case "JS_FUNCTION_EXPRESSION":
		case "JS_METHOD_CLASS_MEMBER":
		case "JS_METHOD_OBJECT_MEMBER":
			return node.parameters?.items ?? [];
		default:
			return [];
	}
};

const readBinding = (parameter: AnyJsAstNode | undefined) =>
	parameter?.kind === "JS_FORMAL_PARAMETER" ||
	parameter?.kind === "JS_REST_PARAMETER"
		? parameter.binding
		: parameter;

const readName = (node: AnyJsAstNode) => {
	if (node.kind === "JS_REFERENCE_IDENTIFIER") return node.valueToken;
	if (node.kind === "JS_IDENTIFIER_ASSIGNMENT") return node.nameToken;
	return undefined;
};

const hasName = (node: AnyJsAstNode | undefined, name: string) =>
	node !== undefined &&
	[node, ...node.descendants(referenceKindSet)].some(
		(part) => readName(part) === name,
	);

const isZod = (declaration: AnyJsAstNode | undefined) => {
	const specifier = declaration?.parent;
	const isExportOfZ =
		specifier?.kind === "JS_DEFAULT_IMPORT_SPECIFIER" ||
		specifier?.kind === "JS_NAMESPACE_IMPORT_SPECIFIER" ||
		(specifier?.kind === "JS_SHORTHAND_NAMED_IMPORT_SPECIFIER" &&
			declaration?.text === "z") ||
		(specifier?.kind === "JS_NAMED_IMPORT_SPECIFIER" &&
			specifier.name?.text === "z");
	return (
		isExportOfZ &&
		specifier
			.ancestors()
			.some(
				(ancestor) =>
					"source" in ancestor &&
					ancestor.source?.kind === "JS_MODULE_SOURCE" &&
					ancestor.source.valueToken?.slice(1, -1) === "zod",
			)
	);
};

const isValidator = (
	callee: AnyJsAstNode | undefined,
	model: SemanticModel,
) => {
	if (callee?.kind !== "JS_STATIC_MEMBER_EXPRESSION") return false;
	if (callee.object?.kind !== "JS_IDENTIFIER_EXPRESSION") return false;
	return (
		validatorList.includes(callee.member?.text ?? "") &&
		isZod(findDeclaration(callee.object.name, model))
	);
};

const isValidation = (use: JsAstNode, model: SemanticModel) => {
	const list = use.ancestors().find((ancestor) => !holderKindSet.has(ancestor));
	if (list?.kind !== "JS_CALL_ARGUMENT_LIST") return false;
	const call = list.parent?.parent;
	if (call?.kind !== "JS_CALL_EXPRESSION") return false;
	const [schema, value] = call.arguments?.args ?? [];
	const name = use.text;
	return (
		isValidator(call.callee, model) &&
		!hasName(schema, name) &&
		hasName(value, name)
	);
};

const findFirstUse = (
	owner: AnyJsAstNode,
	binding: AnyJsAstNode,
	model: SemanticModel,
) => {
	const depth = binding.ancestors().length;
	return owner
		.descendants(referenceKindSet)
		.find(
			(use) =>
				readName(use) === binding.text &&
				!use.ancestors().some((ancestor) => typeUseKindSet.has(ancestor)) &&
				findDeclaration(use, model)?.ancestors().length === depth,
		);
};

const refuseEarlyUse = (owner: AnyJsAstNode, model: SemanticModel) => {
	for (const parameter of listParameter(owner)) {
		if (parameter?.kind === "TS_THIS_PARAMETER") continue;
		const binding = readBinding(parameter);
		if (binding === undefined) continue;
		const isNamed = binding.kind === "JS_IDENTIFIER_BINDING";
		const use = isNamed ? findFirstUse(owner, binding, model) : undefined;
		if (isNamed && (use === undefined || isValidation(use, model))) continue;
		registerDiagnostic(
			binding,
			"error",
			"inputs: validate the parameter before you use it. Its first use is the value in z.parse(<schema>, <value>) or z.safeParse(<schema>, <value>) of zod.",
		);
	}
};

export const unvalidatedInput = defineRule({
	query: ast("JS_MODULE", { semantic: true }),
	run(root, context) {
		const queue: AnyJsAstNode[] = [
			...root.descendants(exportKindSet),
			...root.descendants(classMemberKindSet).filter(isPublic),
		];
		const seenSet = new Set<string>();
		for (const node of queue) {
			const nextList = listExported(node, context.model)
				.filter((next) => next !== undefined)
				.filter(
					(next) =>
						node.kind !== "JS_REFERENCE_IDENTIFIER" || !seenSet.has(next.text),
				);
			nextList.forEach((next) => {
				seenSet.add(next.text);
			});
			queue.push(...nextList);
		}
		queue
			.filter((node) => functionKindSet.has(node))
			.forEach((node) => {
				refuseEarlyUse(node, context.model);
			});
	},
});
