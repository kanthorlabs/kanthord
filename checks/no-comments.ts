import {
	ast,
	defineRule,
	type JsAstElement,
	registerDiagnostic,
	type TriviaPiece,
} from "@biomejs/runtime/plugin";

const commentListOf = (element: JsAstElement): readonly TriviaPiece[] => {
	if ("childrenWithTokens" in element) {
		return element.childrenWithTokens().flatMap(commentListOf);
	}
	return [...element.leadingComments(), ...element.trailingComments()];
};

export const noComment = defineRule({
	query: ast("JS_MODULE", "JS_SCRIPT"),
	run(root) {
		for (const comment of commentListOf(root)) {
			registerDiagnostic(comment, "error", "A code comment is forbidden.");
		}
	},
});
