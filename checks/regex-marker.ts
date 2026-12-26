import {
	type AnyJsAstNode,
	type JsAstElement,
	type JsAstNode,
	nodeKinds,
	type TriviaPiece,
} from "@biomejs/runtime/plugin";
import { readMember, unwrap } from "./module-reference.ts";
import { wrapperKindSet } from "./syntax.ts";

const prefix = "// allow-regex: ";

const textMethodList = ["match", "search"];

const textKindSet = nodeKinds(
	"JS_STRING_LITERAL_EXPRESSION",
	"JS_TEMPLATE_EXPRESSION",
);

export const regexName = "RegExp";

export const callKindSet = nodeKinds("JS_CALL_EXPRESSION", "JS_NEW_EXPRESSION");

export const findUser = (node: JsAstNode) =>
	node.ancestors().find((ancestor) => !wrapperKindSet.has(ancestor));

const isRegexCall = (node: JsAstElement) => {
	if (!callKindSet.has(node)) return false;
	const callee = unwrap(node.callee);
	const name =
		callee?.kind === "JS_IDENTIFIER_EXPRESSION"
			? callee.name?.valueToken
			: readMember(callee);
	return name === regexName;
};

const isTextMethodName = (node: AnyJsAstNode) => {
	const member = node.parent;
	if (!textMethodList.includes(readMember(member) ?? "")) return false;
	if (member === undefined || !("member" in member)) return false;
	if (member.member?.text !== node.text) return false;
	const call = findUser(member);
	if (call?.kind !== "JS_CALL_EXPRESSION") return false;
	return textKindSet.has(unwrap(call.arguments?.args[0]));
};

const isRegex = (element: JsAstElement): element is AnyJsAstNode => {
	if (element.kind === "JS_REGEX_LITERAL_EXPRESSION") return true;
	if (element.kind === "JS_NAME") return isTextMethodName(element);
	if (element.kind === "JS_STRING_LITERAL_EXPRESSION") {
		return isTextMethodName(element);
	}
	return isRegexCall(element);
};

const listElement = (element: JsAstElement): readonly JsAstElement[] =>
	"childrenWithTokens" in element
		? [element, ...element.childrenWithTokens().flatMap(listElement)]
		: [element];

const isMarker = (comment: string) =>
	comment.startsWith(prefix) && comment.slice(prefix.length).trim() !== "";

const isBelowMarker = (triviaList: readonly TriviaPiece[]) => {
	const [above, end] = triviaList
		.filter((trivia) => trivia.kind !== "whitespace")
		.slice(-2);
	return end?.kind === "newline" && isMarker(above?.text ?? "");
};

export const readRegexUse = (root: JsAstElement, filePath: string) => {
	const isTest = filePath.endsWith(".test.ts");
	const refusedList: AnyJsAstNode[] = [];
	const commentList: TriviaPiece[] = [];
	const usedSet = new Set<TriviaPiece>();
	let marker: TriviaPiece | undefined;
	let pendingList: AnyJsAstNode[] = [];
	for (const element of listElement(root)) {
		if (isRegex(element)) pendingList.push(element);
		if ("childrenWithTokens" in element) continue;
		const leadingList = element.leadingComments();
		commentList.push(...leadingList, ...element.trailingComments());
		const triviaList = element.leadingTrivia();
		if (triviaList.some((trivia) => trivia.text.includes("\n"))) {
			marker =
				!isTest && isBelowMarker(triviaList) ? leadingList.at(-1) : undefined;
		}
		if (marker === undefined) refusedList.push(...pendingList);
		if (marker !== undefined && pendingList.length > 0) usedSet.add(marker);
		pendingList = [];
		if (element.text.includes("\n")) marker = undefined;
	}
	const unusedList = commentList.filter((comment) => !usedSet.has(comment));
	return { isTest, refusedList, unusedList };
};
