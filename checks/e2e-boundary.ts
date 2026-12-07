import {
	type AnyJsAstNode,
	ast,
	defineRule,
	registerDiagnostic,
} from "@biomejs/runtime/plugin";
import { runnerImportListOf, textOf } from "./runner.ts";

const e2eDirectory = "e2e";
const mockName = "mock";
const absolutePrefixList = ["/", "file:", "#"];
const importMessage =
	"An E2E test imports nothing from outside `e2e/`. Run our program as a user runs it.";
const mockMessage =
	"An E2E test does not use `mock` of `node:test`. Fake an external platform with a program in `e2e/`, and use the real one for everything that we control.";

const depthOf = (filePath: string): number => {
	const partList = filePath.replaceAll("\\", "/").split("/");
	return partList.length - 2 - partList.lastIndexOf(e2eDirectory);
};

const stepOf = (part: string): number => {
	if (part === "..") {
		return -1;
	}
	return part === "" || part === "." ? 0 : 1;
};

const climbOf = (specifier: string): number => {
	let level = 0;
	let lowest = 0;
	for (const part of specifier.split("/")) {
		level += stepOf(part);
		lowest = Math.min(lowest, level);
	}
	return -lowest;
};

const isOutside = (specifier: string, filePath: string): boolean =>
	specifier.startsWith(".")
		? climbOf(specifier) > depthOf(filePath)
		: absolutePrefixList.some((prefix) => specifier.startsWith(prefix));

const isQuoted = (node: AnyJsAstNode | undefined): boolean =>
	node?.kind === "JS_STRING_LITERAL_EXPRESSION" ||
	node?.kind === "JS_MODULE_SOURCE";

export const e2eImport = defineRule({
	query: ast("JS_MODULE_SOURCE", "JS_IMPORT_CALL_EXPRESSION"),
	run(node, context) {
		const source =
			node.kind === "JS_MODULE_SOURCE" ? node : node.arguments?.args[0];
		const isRefused =
			source === undefined ||
			!isQuoted(source) ||
			isOutside(textOf(source).slice(1, -1), context.filePath);
		if (isRefused) {
			registerDiagnostic(source ?? node, "error", importMessage);
		}
	},
});

export const e2eMockImport = defineRule({
	query: ast("JS_MODULE", "JS_SCRIPT"),
	run(root) {
		const mockImportList = runnerImportListOf(root).filter(
			(runnerImport) => runnerImport.name === mockName,
		);
		for (const mockImport of mockImportList) {
			registerDiagnostic(mockImport.node, "error", mockMessage);
		}
	},
});

const unquote = (text: string): string => {
	const quote = text.at(0);
	const isQuoted =
		text.length > 1 &&
		(quote === '"' || quote === "'" || quote === "`") &&
		text.at(-1) === quote;
	return isQuoted ? text.slice(1, -1) : text;
};

const memberOf = (node: AnyJsAstNode): AnyJsAstNode | undefined => {
	switch (node.kind) {
		case "JS_STATIC_MEMBER_EXPRESSION":
		case "JS_COMPUTED_MEMBER_EXPRESSION":
		case "JS_OBJECT_BINDING_PATTERN_PROPERTY":
			return node.member;
		case "JS_OBJECT_BINDING_PATTERN_SHORTHAND_PROPERTY":
			return node.identifier;
		default:
			return undefined;
	}
};

export const e2eMockMember = defineRule({
	query: ast(
		"JS_STATIC_MEMBER_EXPRESSION",
		"JS_COMPUTED_MEMBER_EXPRESSION",
		"JS_OBJECT_BINDING_PATTERN_PROPERTY",
		"JS_OBJECT_BINDING_PATTERN_SHORTHAND_PROPERTY",
	),
	run(node) {
		const member = memberOf(node);
		if (unquote(textOf(member)) === mockName) {
			registerDiagnostic(member ?? node, "error", mockMessage);
		}
	},
});
