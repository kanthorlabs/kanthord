import { ast, defineRule, registerDiagnostic } from "@biomejs/runtime/plugin";
import { readRegexUse } from "./regex-marker.ts";

export const noComment = defineRule({
	query: ast("JS_MODULE", "JS_SCRIPT", "TS_DECLARATION_MODULE"),
	run(root, context) {
		for (const comment of readRegexUse(root, context.filePath).unusedList) {
			registerDiagnostic(
				comment,
				"error",
				"comments: remove the comment. Say it with a name or a test.",
			);
		}
	},
});
