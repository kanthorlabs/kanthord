import {
	type AnyJsAstNode,
	ast,
	defineRule,
	type JsAstElement,
	nodeKinds,
	registerDiagnostic,
} from "@biomejs/runtime/plugin";
import { isPassedToCall } from "./call-argument.ts";

const elseMessage =
	"An `else` is forbidden. Return early from the `if`, and let the happy case follow it.";
const branchMessage =
	"A branch sits inside no other branch. A branch is an `if`, a `switch`, a loop or a `try`. Return early, or move the inner branch into a function.";
const functionMessage =
	"A function is declared at the top level of a file. Only a function that a call receives sits inside another function.";

const elseKindSet = nodeKinds("JS_ELSE_CLAUSE");
const branchKindSet = nodeKinds(
	"JS_IF_STATEMENT",
	"JS_SWITCH_STATEMENT",
	"JS_FOR_STATEMENT",
	"JS_FOR_IN_STATEMENT",
	"JS_FOR_OF_STATEMENT",
	"JS_WHILE_STATEMENT",
	"JS_DO_WHILE_STATEMENT",
	"JS_TRY_STATEMENT",
	"JS_TRY_FINALLY_STATEMENT",
);
const functionKindSet = nodeKinds(
	"JS_ARROW_FUNCTION_EXPRESSION",
	"JS_FUNCTION_EXPRESSION",
	"JS_FUNCTION_DECLARATION",
	"JS_FUNCTION_EXPORT_DEFAULT_DECLARATION",
	"JS_METHOD_CLASS_MEMBER",
	"JS_METHOD_OBJECT_MEMBER",
	"JS_CONSTRUCTOR_CLASS_MEMBER",
	"JS_GETTER_CLASS_MEMBER",
	"JS_GETTER_OBJECT_MEMBER",
	"JS_SETTER_CLASS_MEMBER",
	"JS_SETTER_OBJECT_MEMBER",
	"JS_STATIC_INITIALIZATION_BLOCK_CLASS_MEMBER",
);
const accessorKindSet = nodeKinds(
	"JS_GETTER_OBJECT_MEMBER",
	"JS_SETTER_OBJECT_MEMBER",
);
const walkedKindSet = elseKindSet.union(branchKindSet).union(functionKindSet);

const isReceivedByCall = (node: AnyJsAstNode): boolean =>
	isPassedToCall(accessorKindSet.has(node) ? node.parent : node);

const headOf = (node: AnyJsAstNode): JsAstElement =>
	node.childrenWithTokens()[0] ?? node;

const enterFunction = (node: AnyJsAstNode, depthList: number[]): void => {
	if (depthList.length > 1 && !isReceivedByCall(node)) {
		registerDiagnostic(headOf(node), "error", functionMessage);
	}
	depthList.push(0);
};

const enterBranch = (node: AnyJsAstNode, depthList: number[]): void => {
	const depth = depthList.pop() ?? 0;
	if (depth > 0 && node.parent?.kind !== "JS_ELSE_CLAUSE") {
		registerDiagnostic(headOf(node), "error", branchMessage);
	}
	depthList.push(depth + 1);
};

const enter = (node: AnyJsAstNode, depthList: number[]): void => {
	if (elseKindSet.has(node)) {
		registerDiagnostic(headOf(node), "error", elseMessage);
		return;
	}
	if (functionKindSet.has(node)) {
		enterFunction(node, depthList);
		return;
	}
	enterBranch(node, depthList);
};

const exit = (node: AnyJsAstNode, depthList: number[]): void => {
	if (elseKindSet.has(node)) {
		return;
	}
	const depth = depthList.pop() ?? 0;
	if (branchKindSet.has(node)) {
		depthList.push(depth - 1);
	}
};

export const linearBranch = defineRule({
	query: ast("JS_MODULE", "JS_SCRIPT"),
	run(root) {
		const depthList = [0];
		root.walk(
			walkedKindSet,
			(node) => enter(node, depthList),
			(node) => exit(node, depthList),
		);
	},
});
