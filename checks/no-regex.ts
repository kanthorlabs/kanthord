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

const regexName = "RegExp";

const quotedRegexNameSet = new Set(
	["'", '"', "`"].map((quote) => `${quote}${regexName}${quote}`),
);

const globalObjectNameSet = new Set(["globalThis", "global", "window", "self"]);

const isGlobalObject = (node: AnyJsAstNode | undefined): boolean =>
	globalObjectNameSet.has(node?.text.trim() ?? "");

const isRegexReference = (node: AnyJsAstNode): boolean => {
	switch (node.kind) {
		case "JS_IDENTIFIER_EXPRESSION":
			return node.name?.text.trim() === regexName;
		case "JS_STATIC_MEMBER_EXPRESSION":
			return (
				isGlobalObject(node.object) && node.member?.text.trim() === regexName
			);
		case "JS_COMPUTED_MEMBER_EXPRESSION":
			return (
				isGlobalObject(node.object) &&
				quotedRegexNameSet.has(node.member?.text.trim() ?? "")
			);
		default:
			return false;
	}
};

const isRegex = (node: AnyJsAstNode): boolean =>
	node.kind === "JS_REGEX_LITERAL_EXPRESSION" || isRegexReference(node);

const report = (scope: Scope): void => {
	const refusedRegexList = scope.markerList.length === 0 ? scope.regexList : [];
	const strayMarkerList = scope.regexList.length === 0 ? scope.markerList : [];
	for (const regex of refusedRegexList) {
		registerDiagnostic(
			regex,
			"error",
			"A regular expression is forbidden. Parse the text with code, or put the marker comment `// allow-regex: <reason>` on its statement.",
		);
	}
	for (const marker of strayMarkerList) {
		registerDiagnostic(
			marker,
			"error",
			"The marker comment has no regular expression in its statement.",
		);
	}
};

const isNode = (element: JsAstElement): element is AnyJsAstNode =>
	"childrenWithTokens" in element;

const visitStatement = (statement: AnyJsAstNode): void => {
	const scope: Scope = { regexList: [], markerList: [] };
	visit(statement, scope);
	report(scope);
};

const visit = (element: JsAstElement, scope: Scope): void => {
	if (!isNode(element)) {
		scope.markerList.push(
			...element.leadingComments().filter(isRegexMarker),
			...element.trailingComments().filter(isRegexMarker),
		);
		return;
	}
	if (isRegex(element)) {
		scope.regexList.push(element);
	}
	const childList = element.childrenWithTokens();
	const statementList = scopeListKindSet.has(element.kind)
		? childList.filter(isNode)
		: [];
	const partList = scopeListKindSet.has(element.kind)
		? childList.filter((child) => !isNode(child))
		: childList;
	for (const part of partList) {
		visit(part, scope);
	}
	for (const statement of statementList) {
		visitStatement(statement);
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
