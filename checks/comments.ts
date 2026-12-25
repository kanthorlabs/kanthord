import {
	ast,
	defineRule,
	type JsAstElement,
	registerDiagnostic,
	type TriviaPiece,
} from "@biomejs/runtime/plugin";

const listComment = (element: JsAstElement): readonly TriviaPiece[] =>
	"childrenWithTokens" in element
		? element.childrenWithTokens().flatMap(listComment)
		: [...element.leadingComments(), ...element.trailingComments()];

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
