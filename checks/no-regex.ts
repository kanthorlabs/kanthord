import {
	type AnyJsAstNode,
	ast,
	defineRule,
	type JsAstElement,
	registerDiagnostic,
	type TriviaPiece,
} from "@biomejs/runtime/plugin";
import { isRegexMarker, isTestFile } from "./regex-marker.ts";

interface Scope {
	regexList: AnyJsAstNode[];
	markerList: TriviaPiece[];
}

const scopeListKindSet = new Set([
	"JS_MODULE_ITEM_LIST",
	"JS_STATEMENT_LIST",
	"JS_CLASS_MEMBER_LIST",
]);

const isConstruction = (node: AnyJsAstNode): boolean =>
	(node.kind === "JS_NEW_EXPRESSION" || node.kind === "JS_CALL_EXPRESSION") &&
	node.callee?.text.trim() === "RegExp";

const isRegex = (node: AnyJsAstNode): boolean =>
	node.kind === "JS_REGEX_LITERAL_EXPRESSION" || isConstruction(node);

const report = (scope: Scope): void => {
	if (scope.markerList.length === 0) {
		for (const regex of scope.regexList) {
			registerDiagnostic(
				regex,
				"error",
				"A regular expression is forbidden. Parse the text with code, or put the marker comment `// allow-regex: <reason>` on its statement.",
			);
		}
	}
	if (scope.regexList.length === 0) {
		for (const marker of scope.markerList) {
			registerDiagnostic(
				marker,
				"error",
				"The marker comment has no regular expression in its statement.",
			);
		}
	}
};

const visit = (element: JsAstElement, scope: Scope): void => {
	if (!("childrenWithTokens" in element)) {
		scope.markerList.push(
			...element.leadingComments().filter(isRegexMarker),
			...element.trailingComments().filter(isRegexMarker),
		);
		return;
	}
	if (isRegex(element)) {
		scope.regexList.push(element);
	}
	for (const child of element.childrenWithTokens()) {
		const isStatement =
			scopeListKindSet.has(element.kind) && "childrenWithTokens" in child;
		if (isStatement) {
			const inner: Scope = { regexList: [], markerList: [] };
			visit(child, inner);
			report(inner);
		} else {
			visit(child, scope);
		}
	}
};

export const noRegex = defineRule({
	query: ast("JS_MODULE", "JS_SCRIPT"),
	run(root, context) {
		if (isTestFile(context.filePath)) {
			return;
		}
		const scope: Scope = { regexList: [], markerList: [] };
		visit(root, scope);
		report(scope);
	},
});
