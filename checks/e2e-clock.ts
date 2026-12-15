import {
	type AnyJsAstNode,
	ast,
	defineRule,
	registerDiagnostic,
} from "@biomejs/runtime/plugin";
import { isDigit, isLower, isUpper } from "./text.ts";

const timerModuleSet = new Set([
	"node:timers",
	"timers",
	"node:timers/promises",
	"timers/promises",
]);
const timerNameSet = new Set(["setTimeout", "setInterval"]);
const signalName = "AbortSignal";
const signalTimerName = "timeout";
const textKindSet = new Set([
	"JS_STRING_LITERAL_EXPRESSION",
	"JS_TEMPLATE_CHUNK_ELEMENT",
]);
const quoteSet = new Set(['"', "'", "`"]);
const holdWord = "sleep";
const timerMessage =
	"An E2E test uses no timer of its own: no `node:timers`, no `setTimeout`, no `setInterval` and no `AbortSignal.timeout`. Wait for an event with `Wait`, `endOf` or a `waitFor…` of `e2e/support/`.";
const commandMessage =
	"A command in an E2E test holds no `sleep`. Hold a step with `holdCommandOf` or `foreverStep`, and wait for an event with `Wait`, `endOf` or a `waitFor…`, all of `e2e/support/`.";

const contentOf = (node: AnyJsAstNode): string => {
	const text = node.text.trim();
	const isQuoted =
		text.length > 1 &&
		quoteSet.has(text.charAt(0)) &&
		text.at(-1) === text.charAt(0);
	return isQuoted ? text.slice(1, -1) : text;
};

const isWordPart = (character: string): boolean =>
	isLower(character) ||
	isUpper(character) ||
	isDigit(character) ||
	character === "_" ||
	character === "-";

const wordListOf = (text: string): string[] =>
	[...text]
		.map((character) => (isWordPart(character) ? character : " "))
		.join("")
		.split(" ");

const objectOf = (node: AnyJsAstNode | undefined): string => {
	switch (node?.kind) {
		case "JS_STATIC_MEMBER_EXPRESSION":
		case "JS_COMPUTED_MEMBER_EXPRESSION":
			return node.object?.text.trim() ?? "";
		default:
			return "";
	}
};

const isSignalTimer = (node: AnyJsAstNode): boolean =>
	contentOf(node) === signalTimerName && objectOf(node.parent) === signalName;

const isTimer = (node: AnyJsAstNode): boolean =>
	timerModuleSet.has(contentOf(node)) ||
	timerNameSet.has(contentOf(node)) ||
	isSignalTimer(node);

const isHold = (node: AnyJsAstNode): boolean =>
	textKindSet.has(node.kind) && wordListOf(contentOf(node)).includes(holdWord);

export const e2eClock = defineRule({
	query: ast(
		"JS_MODULE_SOURCE",
		"JS_STRING_LITERAL_EXPRESSION",
		"JS_TEMPLATE_CHUNK_ELEMENT",
		"JS_REFERENCE_IDENTIFIER",
		"JS_NAME",
		"JS_IDENTIFIER_BINDING",
		"JS_LITERAL_MEMBER_NAME",
	),
	run(node) {
		if (isTimer(node)) {
			registerDiagnostic(node, "error", timerMessage);
		}
		if (isHold(node)) {
			registerDiagnostic(node, "error", commandMessage);
		}
	},
});
