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
		for (const runnerImport of runnerImportListOf(root)) {
			if (runnerImport.name === mockName) {
				registerDiagnostic(runnerImport.node, "error", mockMessage);
			}
		}
	},
});

export const e2eMockMember = defineRule({
	query: ast("JS_STATIC_MEMBER_EXPRESSION"),
	run(node) {
		if (textOf(node.member) === mockName) {
			registerDiagnostic(node.member ?? node, "error", mockMessage);
		}
	},
});
