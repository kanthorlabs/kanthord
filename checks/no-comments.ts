import {
	ast,
	defineRule,
	type JsAstElement,
	registerDiagnostic,
	type TriviaPiece,
} from "@biomejs/runtime/plugin";
import { isRegexMarker, isTestFile } from "./regex-marker.ts";

const commentListOf = (element: JsAstElement): readonly TriviaPiece[] => {
	if ("childrenWithTokens" in element) {
		return element.childrenWithTokens().flatMap(commentListOf);
	}
	return [...element.leadingComments(), ...element.trailingComments()];
};

export const noComment = defineRule({
	query: ast("JS_MODULE", "JS_SCRIPT"),
	run(root, context) {
		const isMarkerAllowed = !isTestFile(context.filePath);
		const refusedList = commentListOf(root).filter(
			(comment) => !(isMarkerAllowed && isRegexMarker(comment)),
		);
		for (const comment of refusedList) {
			registerDiagnostic(comment, "error", "A code comment is forbidden.");
		}
	},
});
