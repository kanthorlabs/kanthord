import type { AnyJsAstNode } from "@biomejs/runtime/plugin";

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

export const isPassedToCall = (node: AnyJsAstNode | undefined): boolean =>
	node !== undefined &&
	(node.kind === "JS_CALL_ARGUMENT_LIST" ||
		(argumentPartKindSet.has(node.kind) && isPassedToCall(node.parent)));
