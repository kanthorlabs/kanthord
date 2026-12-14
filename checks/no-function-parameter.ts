import {
	type AnyJsAstNode,
	type AnyTsType,
	ast,
	defineRule,
	type JsCallExpression,
	type JsModule,
	type JsScript,
	nodeKinds,
	registerDiagnostic,
	type TsTypeAliasDeclaration,
} from "@biomejs/runtime/plugin";
import { isPassedToCall } from "./call-argument.ts";

const paramsTypeSuffix = "Params";

const fieldMessage =
	"A field of a `*Params` type is never a function. Return or expose the result, for example a value, a promise, an `AbortSignal` or an async iterator, and let the caller decide.";
const parameterMessage =
	"A parameter is never a function. Return or expose the result and let the caller decide, or use `await using` for a scope.";

const schemaMessage =
	"A field of a `*Params` schema never accepts a function. Return or expose the result, for example a value, a promise, an `AbortSignal` or an async iterator, and let the caller decide.";

const functionSchemaName = "function";
const schemaNameSet = new Set(["custom"]);
const callKindSet = nodeKinds("JS_CALL_EXPRESSION");
const aliasKindSet = nodeKinds("TS_TYPE_ALIAS_DECLARATION");
const interfaceKindSet = nodeKinds("TS_INTERFACE_DECLARATION");
const parameterKindSet = nodeKinds(
	"JS_FORMAL_PARAMETER",
	"JS_REST_PARAMETER",
	"TS_PROPERTY_PARAMETER",
);
const functionTypeKindSet = nodeKinds(
	"TS_FUNCTION_TYPE",
	"TS_CONSTRUCTOR_TYPE",
);

const referenceNameOf = (type: AnyTsType): string | undefined =>
	type.kind === "TS_REFERENCE_TYPE" ? type.name?.text.trim() : undefined;

const isFunctionType = (
	type: AnyTsType | undefined,
	aliasSet: Set<string>,
): boolean => {
	if (type === undefined) {
		return false;
	}
	if (functionTypeKindSet.has(type)) {
		return true;
	}
	if (type.kind === "TS_PARENTHESIZED_TYPE") {
		return isFunctionType(type.ty, aliasSet);
	}
	if (type.kind === "TS_UNION_TYPE" || type.kind === "TS_INTERSECTION_TYPE") {
		return type.types.some((variant) => isFunctionType(variant, aliasSet));
	}
	return aliasSet.has(referenceNameOf(type) ?? "");
};

const addFunctionAliasList = (
	aliasList: readonly TsTypeAliasDeclaration[],
	aliasSet: Set<string>,
): void => {
	for (const alias of aliasList) {
		if (isFunctionType(alias.ty, aliasSet)) {
			aliasSet.add(alias.bindingIdentifier?.text.trim() ?? "");
		}
	}
};

const functionAliasSetOf = (root: JsModule | JsScript): Set<string> => {
	const aliasSet = new Set<string>();
	const aliasList = root.descendants(aliasKindSet);
	let size = -1;
	while (size !== aliasSet.size) {
		size = aliasSet.size;
		addFunctionAliasList(aliasList, aliasSet);
	}
	return aliasSet;
};

const isParamsInterface = (node: AnyJsAstNode): boolean =>
	node.kind === "TS_INTERFACE_DECLARATION" &&
	(node.id?.text.trim().endsWith(paramsTypeSuffix) ?? false);

const checkParamsField = (
	member: AnyJsAstNode,
	aliasSet: Set<string>,
): void => {
	const isFunctionField =
		member.kind === "TS_METHOD_SIGNATURE_TYPE_MEMBER" ||
		(member.kind === "TS_PROPERTY_SIGNATURE_TYPE_MEMBER" &&
			isFunctionType(member.typeAnnotation?.ty, aliasSet));
	if (isFunctionField) {
		registerDiagnostic(member, "error", fieldMessage);
	}
};

const ownerOf = (parameter: AnyJsAstNode): AnyJsAstNode | undefined =>
	parameter.ancestors().find((node) => node.kind.endsWith("_PARAMETERS"))
		?.parent;

const typeOf = (parameter: AnyJsAstNode | undefined): AnyTsType | undefined => {
	if (parameter?.kind === "TS_PROPERTY_PARAMETER") {
		return typeOf(parameter.formalParameter);
	}
	return parameter?.kind === "JS_FORMAL_PARAMETER" ||
		parameter?.kind === "JS_REST_PARAMETER"
		? parameter.typeAnnotation?.ty
		: undefined;
};

const checkParameter = (
	parameter: AnyJsAstNode,
	aliasSet: Set<string>,
): void => {
	if (isPassedToCall(ownerOf(parameter))) {
		return;
	}
	if (isFunctionType(typeOf(parameter), aliasSet)) {
		registerDiagnostic(parameter, "error", parameterMessage);
	}
};

const paramsFieldListOf = (root: JsModule | JsScript): AnyJsAstNode[] =>
	root
		.descendants(interfaceKindSet)
		.filter(isParamsInterface)
		.flatMap((declaration) => [...declaration.members]);

const calleeNameOf = (call: JsCallExpression): string => {
	const text = call.callee?.text.trim() ?? "";
	return text.slice(text.lastIndexOf(".") + 1);
};

const isInParamsSchema = (call: JsCallExpression): boolean => {
	const declarator = call
		.ancestors()
		.find((node) => node.kind === "JS_VARIABLE_DECLARATOR");
	return (
		declarator?.kind === "JS_VARIABLE_DECLARATOR" &&
		(declarator.id?.text.trim().endsWith(paramsTypeSuffix) ?? false)
	);
};

const isFunctionSchema = (
	call: JsCallExpression,
	aliasSet: Set<string>,
): boolean => {
	const name = calleeNameOf(call);
	const typeList = call.typeArguments?.tsTypeArgumentList ?? [];
	return (
		name === functionSchemaName ||
		(schemaNameSet.has(name) &&
			typeList.some((type) => isFunctionType(type, aliasSet)))
	);
};

export const noFunctionParameter = defineRule({
	query: ast("JS_MODULE", "JS_SCRIPT"),
	run(root) {
		const aliasSet = functionAliasSetOf(root);
		for (const member of paramsFieldListOf(root)) {
			checkParamsField(member, aliasSet);
		}
		for (const parameter of root.descendants(parameterKindSet)) {
			checkParameter(parameter, aliasSet);
		}
		for (const call of root.descendants(callKindSet)) {
			if (isInParamsSchema(call) && isFunctionSchema(call, aliasSet)) {
				registerDiagnostic(call, "error", schemaMessage);
			}
		}
	},
});
