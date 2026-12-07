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
	"A branch sits inside no other branch, except an `if` inside a loop. A branch is an `if`, a `switch`, a loop or a `try`. Return early, or move the inner branch into a function.";
const functionMessage =
	"A function is declared at the top level of a file. Only a function that a call receives sits inside another function.";

type Scope = "function" | "loop" | "branch";

const elseKindSet = nodeKinds("JS_ELSE_CLAUSE");
const ifKindSet = nodeKinds("JS_IF_STATEMENT");
const loopKindSet = nodeKinds(
	"JS_FOR_STATEMENT",
	"JS_FOR_IN_STATEMENT",
	"JS_FOR_OF_STATEMENT",
	"JS_WHILE_STATEMENT",
	"JS_DO_WHILE_STATEMENT",
);
const branchKindSet = ifKindSet
	.union(loopKindSet)
	.union(
		nodeKinds(
			"JS_SWITCH_STATEMENT",
			"JS_TRY_STATEMENT",
			"JS_TRY_FINALLY_STATEMENT",
		),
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
	node.childrenWithTokens().find((child) => child.text !== "") ?? node;

const scopeOf = (node: AnyJsAstNode): Scope => {
	if (functionKindSet.has(node)) {
		return "function";
	}
	return loopKindSet.has(node) ? "loop" : "branch";
};

const isLinear = (node: AnyJsAstNode, scopeList: Scope[]): boolean => {
	const holderList = scopeList.slice(scopeList.lastIndexOf("function") + 1);
	const isIfInLoop =
		ifKindSet.has(node) && holderList.length === 1 && holderList[0] === "loop";
	return (
		holderList.length === 0 ||
		isIfInLoop ||
		node.parent?.kind === "JS_ELSE_CLAUSE"
	);
};

const enter = (node: AnyJsAstNode, scopeList: Scope[]): void => {
	if (elseKindSet.has(node)) {
		registerDiagnostic(headOf(node), "error", elseMessage);
		return;
	}
	const scope = scopeOf(node);
	const isNestedFunction =
		scope === "function" &&
		scopeList.includes("function") &&
		!isReceivedByCall(node);
	if (isNestedFunction) {
		registerDiagnostic(headOf(node), "error", functionMessage);
	}
	if (scope !== "function" && !isLinear(node, scopeList)) {
		registerDiagnostic(headOf(node), "error", branchMessage);
	}
	scopeList.push(scope);
};

const exit = (node: AnyJsAstNode, scopeList: Scope[]): void => {
	if (!elseKindSet.has(node)) {
		scopeList.pop();
	}
};

export const linearBranch = defineRule({
	query: ast("JS_MODULE", "JS_SCRIPT"),
	run(root) {
		const scopeList: Scope[] = [];
		root.walk(
			walkedKindSet,
			(node) => enter(node, scopeList),
			(node) => exit(node, scopeList),
		);
	},
});
