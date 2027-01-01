import {
	ast,
	defineRule,
	type JsAstNode,
	nodeKinds,
	registerDiagnostic,
} from "@biomejs/runtime/plugin";
import { functionKindSet } from "./function-kind.ts";

const loopKindList = [
	"JS_DO_WHILE_STATEMENT",
	"JS_FOR_IN_STATEMENT",
	"JS_FOR_OF_STATEMENT",
	"JS_FOR_STATEMENT",
	"JS_WHILE_STATEMENT",
] as const;

const branchKindList = [
	...loopKindList,
	"JS_IF_STATEMENT",
	"JS_SWITCH_STATEMENT",
	"JS_TRY_FINALLY_STATEMENT",
	"JS_TRY_STATEMENT",
] as const;

const loopKindSet = nodeKinds(...loopKindList);
const branchKindSet = nodeKinds(...branchKindList);

const listOuterBranch = (node: JsAstNode) => {
	const ancestorList = node.ancestors();
	const end = ancestorList.findIndex((ancestor) =>
		functionKindSet.has(ancestor),
	);
	return ancestorList
		.slice(0, end === -1 ? ancestorList.length : end)
		.filter((ancestor) => branchKindSet.has(ancestor));
};

export const noElse = defineRule({
	query: ast("JS_ELSE_CLAUSE"),
	run(node) {
		registerDiagnostic(
			node,
			"error",
			"branches: do not use else. Return early or move the choice into a function.",
		);
	},
});

export const noNestedBranch = defineRule({
	query: ast(...branchKindList),
	run(node) {
		const [outer, second] = listOuterBranch(node);
		if (outer === undefined) return;
		const isIfInLoop =
			node.kind === "JS_IF_STATEMENT" &&
			second === undefined &&
			loopKindSet.has(outer);
		if (isIfInLoop) return;
		registerDiagnostic(
			node,
			"error",
			"branches: do not nest a branch in a branch. Only an if directly in a loop is allowed.",
		);
	},
});
