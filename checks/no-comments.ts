import {
	ast,
	defineRule,
	type JsAstElement,
	registerDiagnostic,
	type TriviaPiece,
} from "@biomejs/runtime/plugin";

const commentsOf = (element: JsAstElement): readonly TriviaPiece[] => {
	if ("childrenWithTokens" in element) {
		return element.childrenWithTokens().flatMap(commentsOf);
	}
	return [...element.leadingComments(), ...element.trailingComments()];
};

export const noComments = defineRule({
	query: ast("JS_MODULE", "JS_SCRIPT"),
	run(root) {
		for (const comment of commentsOf(root)) {
			registerDiagnostic(comment, "error", "A code comment is forbidden.");
		}
	},
});
