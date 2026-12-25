import { ast, defineRule, registerDiagnostic } from "@biomejs/runtime/plugin";
import {
	functionKindList,
	functionKindSet,
	isPassedToCall,
} from "./function-kind.ts";

export const noNestedFunction = defineRule({
	query: ast(...functionKindList),
	run(node) {
		if (isPassedToCall(node)) return;
		const isNested = node
			.ancestors()
			.some((ancestor) => functionKindSet.has(ancestor));
		if (!isNested) return;
		registerDiagnostic(
			node,
			"error",
			"nesting: declare the function outside, or pass it directly to a call.",
		);
	},
});
