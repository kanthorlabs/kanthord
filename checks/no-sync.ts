import {
	type AnyJsAstNode,
	ast,
	defineRule,
	registerDiagnostic,
} from "@biomejs/runtime/plugin";
import {
	defaultName,
	moduleImportListOf,
	namespaceName,
	type RunnerImport,
	textOf,
} from "./runner.ts";

const blockingModuleSet = new Set([
	"node:fs",
	"fs",
	"node:child_process",
	"child_process",
]);
const loaderNameSet = new Set(["require", "getBuiltinModule"]);
const syncEnding = "Sync";
const testFileEnding = ".test.ts";
const importMessage =
	"A method that blocks the main thread is forbidden in a program. Use the async method of `node:fs/promises` or of `node:child_process`.";
const wholeMessage =
	"A program imports `node:fs` and `node:child_process` by name, never whole, so that no method that blocks the main thread passes by. Import the async method by name, or use `node:fs/promises`.";
const reExportMessage =
	"A program never re-exports from `node:fs` or `node:child_process`, so that no method that blocks the main thread passes by another module. Import the async method by name where it is used.";

const isBlockingModule = (name: string): boolean => blockingModuleSet.has(name);

const isWhole = (moduleImport: RunnerImport): boolean =>
	moduleImport.name === defaultName || moduleImport.name === namespaceName;

const messageOf = (moduleImport: RunnerImport): string | undefined => {
	if (isWhole(moduleImport)) {
		return wholeMessage;
	}
	return moduleImport.name.endsWith(syncEnding) ? importMessage : undefined;
};

const isQuotedModule = (node: AnyJsAstNode | undefined): boolean => {
	const text = textOf(node);
	const isQuoted =
		node?.kind === "JS_STRING_LITERAL_EXPRESSION" ||
		node?.kind === "JS_MODULE_SOURCE";
	return isQuoted && isBlockingModule(text.slice(1, -1));
};

const calleeNameOf = (node: AnyJsAstNode | undefined): string => {
	const text = textOf(node);
	return text.slice(text.lastIndexOf(".") + 1);
};

export const noSyncImport = defineRule({
	query: ast("JS_MODULE", "JS_SCRIPT"),
	run(root, context) {
		if (context.filePath.endsWith(testFileEnding)) {
			return;
		}
		for (const moduleImport of moduleImportListOf(root, blockingModuleSet)) {
			const message = messageOf(moduleImport);
			if (message !== undefined) {
				registerDiagnostic(moduleImport.node, "error", message);
			}
		}
	},
});

export const noSyncLoad = defineRule({
	query: ast("JS_IMPORT_CALL_EXPRESSION", "JS_CALL_EXPRESSION"),
	run(node, context) {
		const isLoad =
			node.kind === "JS_IMPORT_CALL_EXPRESSION" ||
			loaderNameSet.has(calleeNameOf(node.callee));
		const isRefused =
			!context.filePath.endsWith(testFileEnding) &&
			isLoad &&
			isQuotedModule(node.arguments?.args[0]);
		if (isRefused) {
			registerDiagnostic(node, "error", wholeMessage);
		}
	},
});

export const noSyncReExport = defineRule({
	query: ast("JS_EXPORT_FROM_CLAUSE", "JS_EXPORT_NAMED_FROM_CLAUSE"),
	run(node, context) {
		const isRefused =
			!context.filePath.endsWith(testFileEnding) && isQuotedModule(node.source);
		if (isRefused) {
			registerDiagnostic(node, "error", reExportMessage);
		}
	},
});
