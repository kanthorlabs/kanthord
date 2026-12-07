import {
	type AnyJsAstNode,
	ast,
	defineRule,
	registerDiagnostic,
} from "@biomejs/runtime/plugin";

const paramsName = "params";
const paramsTypeSuffix = "Params";

const nameOf = (parameter: AnyJsAstNode): string | undefined =>
	parameter.kind === "JS_FORMAL_PARAMETER" &&
	parameter.binding?.kind === "JS_IDENTIFIER_BINDING"
		? parameter.binding.text.trim()
		: undefined;

const typeNameOf = (parameter: AnyJsAstNode): string | undefined => {
	if (parameter.kind !== "JS_FORMAL_PARAMETER") {
		return undefined;
	}
	const type = parameter.typeAnnotation?.ty;
	return type?.kind === "TS_REFERENCE_TYPE"
		? type.name?.text.trim()
		: undefined;
};

const isCallbackArgument = (node: AnyJsAstNode): boolean =>
	node.parent?.parent?.kind === "JS_CALL_ARGUMENT_LIST";

export const parameterList = defineRule({
	query: ast("JS_PARAMETERS", "JS_CONSTRUCTOR_PARAMETERS"),
	run(node) {
		const itemList = (
			node.kind === "JS_PARAMETERS" ? node.items : node.parameters
		).filter((parameter) => parameter.kind !== "TS_THIS_PARAMETER");
		const libraryOwned = isCallbackArgument(node);

		if (!libraryOwned && itemList.length > 3) {
			registerDiagnostic(
				node,
				"error",
				"A parameter list holds at most three parameters. Move the others into `params`.",
			);
		}
		const third = itemList[2];
		if (!libraryOwned && third !== undefined && nameOf(third) !== paramsName) {
			registerDiagnostic(
				third,
				"error",
				"The third parameter is named `params`.",
			);
		}
		for (const [position, parameter] of itemList.entries()) {
			if (nameOf(parameter) !== paramsName) {
				continue;
			}
			if (position !== itemList.length - 1) {
				registerDiagnostic(
					parameter,
					"error",
					"The parameter `params` is the last parameter.",
				);
			}
			if (!typeNameOf(parameter)?.endsWith(paramsTypeSuffix)) {
				registerDiagnostic(
					parameter,
					"error",
					"The parameter `params` has a named type that ends with `Params`, for example `FooParams`.",
				);
			}
		}
	},
});
