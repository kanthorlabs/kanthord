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

const argumentPartKindSet = new Set([
	"JS_ARROW_FUNCTION_EXPRESSION",
	"JS_FUNCTION_EXPRESSION",
	"JS_METHOD_OBJECT_MEMBER",
	"JS_PROPERTY_OBJECT_MEMBER",
	"JS_OBJECT_MEMBER_LIST",
	"JS_OBJECT_EXPRESSION",
	"JS_ARRAY_ELEMENT_LIST",
	"JS_ARRAY_EXPRESSION",
	"JS_PARENTHESIZED_EXPRESSION",
	"JS_CONDITIONAL_EXPRESSION",
	"TS_AS_EXPRESSION",
	"TS_SATISFIES_EXPRESSION",
	"TS_NON_NULL_ASSERTION_EXPRESSION",
]);

const isPassedToCall = (node: AnyJsAstNode | undefined): boolean =>
	node !== undefined &&
	(node.kind === "JS_CALL_ARGUMENT_LIST" ||
		(argumentPartKindSet.has(node.kind) && isPassedToCall(node.parent)));

export const parameterList = defineRule({
	query: ast("JS_PARAMETERS", "JS_CONSTRUCTOR_PARAMETERS"),
	run(node) {
		if (isPassedToCall(node.parent)) {
			return;
		}
		const itemList = (
			node.kind === "JS_PARAMETERS" ? node.items : node.parameters
		).filter((parameter) => parameter.kind !== "TS_THIS_PARAMETER");

		if (itemList.length > 3) {
			registerDiagnostic(
				node,
				"error",
				"A parameter list holds at most three parameters. Move the others into `params`.",
			);
		}
		const third = itemList[2];
		if (third !== undefined && nameOf(third) !== paramsName) {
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
