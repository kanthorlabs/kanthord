import {
	type AnyJsAstNode,
	ast,
	defineRule,
	type JsAstElement,
	nodeKinds,
	registerDiagnostic,
	type TriviaPiece,
} from "@biomejs/runtime/plugin";
import { isRegexMarker } from "./regex-marker.ts";

const callKindSet = nodeKinds("JS_CALL_EXPRESSION", "JS_NEW_EXPRESSION");

const readCallee = (node: JsAstElement) => {
	if (!callKindSet.has(node)) return undefined;
	const callee = node.callee;
	if (callee?.kind === "JS_IDENTIFIER_EXPRESSION") {
		return callee.name?.valueToken;
	}
	if (callee?.kind !== "JS_STATIC_MEMBER_EXPRESSION") return undefined;
	return callee.member?.kind === "JS_NAME"
		? callee.member.valueToken
		: undefined;
};

const isRegex = (element: JsAstElement): element is AnyJsAstNode =>
	element.kind === "JS_REGEX_LITERAL_EXPRESSION" ||
	readCallee(element) === "RegExp";

const listElement = (element: JsAstElement): readonly JsAstElement[] =>
	"childrenWithTokens" in element
		? [element, ...element.childrenWithTokens().flatMap(listElement)]
		: [element];

const isBelowMarker = (triviaList: readonly TriviaPiece[]) => {
	const [above, end] = triviaList
		.filter((trivia) => trivia.kind !== "whitespace")
		.slice(-2);
	return end?.kind === "newline" && isRegexMarker(above?.text ?? "");
};

export const noRegex = defineRule({
	query: ast("JS_MODULE", "JS_SCRIPT", "TS_DECLARATION_MODULE"),
	run(root, context) {
		const isTest = context.filePath.endsWith(".test.ts");
		const message = isTest
			? "regex: do not use a regular expression in a test. Compare text with a string method."
			: "regex: use a string method, or write // allow-regex: <reason> on the line above the expression.";
		let isMarked = false;
		let pendingList: AnyJsAstNode[] = [];
		for (const element of listElement(root)) {
			if (isRegex(element)) pendingList.push(element);
			if ("childrenWithTokens" in element) continue;
			const triviaList = element.leadingTrivia();
			const isFirst = triviaList.some((trivia) => trivia.text.includes("\n"));
			isMarked = isFirst ? isBelowMarker(triviaList) : isMarked;
			const refusedList = isTest || !isMarked ? pendingList : [];
			refusedList.forEach((node) => {
				registerDiagnostic(node, "error", message);
			});
			pendingList = [];
			isMarked &&= !element.text.includes("\n");
		}
	},
});
