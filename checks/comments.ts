import {
	ast,
	defineRule,
	type JsAstElement,
	registerDiagnostic,
	type TriviaPiece,
} from "@biomejs/runtime/plugin";
import { isRegexMarker } from "./regex-marker.ts";

const listComment = (element: JsAstElement): readonly TriviaPiece[] =>
	"childrenWithTokens" in element
		? element.childrenWithTokens().flatMap(listComment)
		: [
				...element
					.leadingComments()
					.filter((comment) => !isRegexMarker(comment.text)),
				...element.trailingComments(),
			];

export const noComment = defineRule({
	query: ast("JS_MODULE", "JS_SCRIPT", "TS_DECLARATION_MODULE"),
	run(root) {
		for (const comment of listComment(root)) {
			registerDiagnostic(
				comment,
				"error",
				"comments: remove the comment. Say it with a name or a test.",
			);
		}
	},
});
