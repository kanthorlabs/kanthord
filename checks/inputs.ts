import {
	type AnyJsAstNode,
	ast,
	defineRule,
	type JsIdentifierBinding,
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

const typeUseKindSet = nodeKinds(
	"TS_ASSERTS_RETURN_TYPE",
	"TS_PREDICATE_RETURN_TYPE",
	"TS_TYPEOF_TYPE",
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

const listStatement = (owner: AnyJsAstNode) => {
	const body = "body" in owner ? owner.body : undefined;
	return body?.kind === "JS_FUNCTION_BODY" ? body.statements : [];
};

const readConstant = (statement: AnyJsAstNode) => {
	if (statement.kind !== "JS_VARIABLE_STATEMENT") return undefined;
	if (statement.declaration?.kindToken !== "const") return undefined;
	const [declarator, ...otherList] = statement.declaration.declarators;
	const isPlain =
		otherList.length === 0 &&
		declarator?.id?.kind === "JS_IDENTIFIER_BINDING" &&
		declarator.variableAnnotation === undefined;
	return isPlain ? declarator.initializer?.expression : undefined;
};

const readValidated = (statement: AnyJsAstNode, model: SemanticModel) => {
	const call = readConstant(statement);
	if (call?.kind !== "JS_CALL_EXPRESSION") return undefined;
	const [schema, value, ...otherList] = call.arguments?.args ?? [];
	const isValidation =
		isValidator(call.callee, model) &&
		schema?.kind !== "JS_SPREAD" &&
		value?.kind === "JS_IDENTIFIER_EXPRESSION" &&
		otherList.length === 0;
	return isValidation ? value.name?.text : undefined;
};

const countUse = (binding: JsIdentifierBinding, model: SemanticModel) =>
	(model.asBinding(binding)?.allReferences() ?? []).filter(
		(reference) =>
			!reference
				.syntax()
				.ancestors()
				.some((ancestor) => typeUseKindSet.has(ancestor)),
	).length;

const refuseUnvalidated = (owner: AnyJsAstNode, model: SemanticModel) => {
	const parameterList = listParameter(owner).filter(
		(parameter) => parameter?.kind !== "TS_THIS_PARAMETER",
	);
	const validatedList = listStatement(owner)
		.slice(0, parameterList.length)
		.map((statement) => readValidated(statement, model));
	for (const binding of parameterList.map(readBinding)) {
		if (binding === undefined) continue;
		const isAccepted =
			binding.kind === "JS_IDENTIFIER_BINDING" &&
			validatedList.includes(binding.text) &&
			countUse(binding, model) === 1;
		if (isAccepted) continue;
		registerDiagnostic(
			binding,
			"error",
			"inputs: validate the parameter first. Start the body with one const <name> = z.parse(<schema>, <parameter>) for each parameter, or the same with z.safeParse of zod, and use the parameter nowhere else.",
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
				refuseUnvalidated(node, context.model);
			});
	},
});
