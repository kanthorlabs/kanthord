import {
	type AnyJsAstNode,
	ast,
	defineRule,
	type JsAstNode,
	registerDiagnostic,
} from "@biomejs/runtime/plugin";
import { isPassedToCall } from "./function-kind.ts";

const limit = 3;

const paramsName = "params";

const paramsTypeEnding = "Params";

const refuse = (node: JsAstNode, reason: string) => {
	registerDiagnostic(node, "error", `parameters: ${reason}`);
};

const readParameterList = (node: AnyJsAstNode) => {
	switch (node.kind) {
		case "JS_PARAMETERS":
			return { owner: node.parent, parameterList: [...node.items] };
		case "JS_CONSTRUCTOR_PARAMETERS":
			return { owner: node.parent, parameterList: [...node.parameters] };
		case "JS_ARROW_FUNCTION_EXPRESSION": {
			const bare = node.parameters;
			const parameterList =
				bare?.kind === "JS_IDENTIFIER_BINDING" ? [bare] : [];
			return { owner: node, parameterList };
		}
		case "JS_SETTER_CLASS_MEMBER":
		case "JS_SETTER_OBJECT_MEMBER":
		case "TS_SETTER_SIGNATURE_CLASS_MEMBER":
		case "TS_SETTER_SIGNATURE_TYPE_MEMBER":
			return { owner: node, parameterList: [node.parameter] };
		default:
			return { owner: node, parameterList: [] };
	}
};

const readFormal = (parameter: AnyJsAstNode | undefined) =>
	parameter?.kind === "TS_PROPERTY_PARAMETER"
		? (parameter.formalParameter as AnyJsAstNode | undefined)
		: parameter;

const isParams = (parameter: AnyJsAstNode) => {
	const binding =
		parameter.kind === "JS_FORMAL_PARAMETER" ||
		parameter.kind === "JS_REST_PARAMETER"
			? parameter.binding
			: parameter;
	return (
		binding?.kind === "JS_IDENTIFIER_BINDING" &&
		binding.nameToken === paramsName
	);
};

const hasParamsType = (parameter: AnyJsAstNode) => {
	const type =
		parameter.kind === "JS_FORMAL_PARAMETER" ||
		parameter.kind === "JS_REST_PARAMETER"
			? parameter.typeAnnotation?.ty
			: undefined;
	return (
		type?.kind === "TS_REFERENCE_TYPE" &&
		type.name?.kind === "JS_REFERENCE_IDENTIFIER" &&
		type.name.valueToken?.endsWith(paramsTypeEnding) === true
	);
};

export const parameterShape = defineRule({
	query: ast(
		"JS_ARROW_FUNCTION_EXPRESSION",
		"JS_CONSTRUCTOR_PARAMETERS",
		"JS_PARAMETERS",
		"JS_SETTER_CLASS_MEMBER",
		"JS_SETTER_OBJECT_MEMBER",
		"TS_SETTER_SIGNATURE_CLASS_MEMBER",
		"TS_SETTER_SIGNATURE_TYPE_MEMBER",
	),
	run(node) {
		const { owner, parameterList } = readParameterList(node);
		if (isPassedToCall(owner)) return;
		const countedList = parameterList
			.map(readFormal)
			.filter((parameter) => parameter !== undefined)
			.filter((parameter) => parameter.kind !== "TS_THIS_PARAMETER");
		if (countedList.length > limit) {
			refuse(
				node,
				`take at most ${limit} parameters. Pass an object with a named type.`,
			);
		}
		for (const [index, parameter] of countedList.entries()) {
			const isNamedParams = isParams(parameter);
			if (!isNamedParams && index === limit - 1) {
				refuse(parameter, `name the third parameter ${paramsName}.`);
			}
			if (isNamedParams && index !== countedList.length - 1) {
				refuse(parameter, `make ${paramsName} the last parameter.`);
			}
			if (isNamedParams && !hasParamsType(parameter)) {
				refuse(
					parameter,
					`write the type of ${paramsName} as one name that ends with ${paramsTypeEnding}.`,
				);
			}
		}
	},
});

export const namedObjectType = defineRule({
	query: ast("TS_OBJECT_TYPE"),
	run(node) {
		if (node.parent?.kind === "TS_TYPE_ALIAS_DECLARATION") return;
		registerDiagnostic(
			node,
			"error",
			"parameters: name the object type with type <Name> = and use the name.",
		);
	},
});
