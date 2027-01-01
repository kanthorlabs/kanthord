import {
	type AnyJsAstNode,
	type AnyJsIdentifierReference,
	type JsAstElement,
	type JsAstNode,
	nodeKinds,
	type SemanticModel,
} from "@biomejs/runtime/plugin";

export const wrapperKindSet = nodeKinds(
	"JS_PARENTHESIZED_EXPRESSION",
	"TS_AS_EXPRESSION",
	"TS_NON_NULL_ASSERTION_EXPRESSION",
	"TS_SATISFIES_EXPRESSION",
	"TS_TYPE_ASSERTION_EXPRESSION",
);

export const findDeclaration = (
	name: AnyJsAstNode | JsAstNode | undefined,
	model: SemanticModel,
) =>
	name?.kind === "JS_REFERENCE_IDENTIFIER" ||
	name?.kind === "JS_IDENTIFIER_ASSIGNMENT"
		? model.binding(name as AnyJsIdentifierReference)?.syntax()
		: undefined;

export const listElement = (element: JsAstElement): readonly JsAstElement[] =>
	"childrenWithTokens" in element
		? [element, ...element.childrenWithTokens().flatMap(listElement)]
		: [element];
