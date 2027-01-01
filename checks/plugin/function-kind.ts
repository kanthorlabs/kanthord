import { type JsAstNode, nodeKinds } from "@biomejs/runtime/plugin";

export const functionKindList = [
	"JS_ARROW_FUNCTION_EXPRESSION",
	"JS_CONSTRUCTOR_CLASS_MEMBER",
	"JS_FUNCTION_DECLARATION",
	"JS_FUNCTION_EXPORT_DEFAULT_DECLARATION",
	"JS_FUNCTION_EXPRESSION",
	"JS_GETTER_CLASS_MEMBER",
	"JS_GETTER_OBJECT_MEMBER",
	"JS_METHOD_CLASS_MEMBER",
	"JS_METHOD_OBJECT_MEMBER",
	"JS_SETTER_CLASS_MEMBER",
	"JS_SETTER_OBJECT_MEMBER",
] as const;

export const functionKindSet = nodeKinds(...functionKindList);

const callKindSet = nodeKinds("JS_CALL_EXPRESSION", "JS_NEW_EXPRESSION");

export const isPassedToCall = (node: JsAstNode | undefined) => {
	const list = node?.parent;
	return (
		list?.kind === "JS_CALL_ARGUMENT_LIST" &&
		callKindSet.has(list.parent?.parent)
	);
};
