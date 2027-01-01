import {
	type AnyJsAstNode,
	ast,
	defineRule,
	registerDiagnostic,
} from "@biomejs/runtime/plugin";
import {
	builtinLoaderName,
	readImported,
	readPlain,
	readReference,
	referenceQuery,
	requireName,
	stripPrefix,
} from "./module-reference.ts";
import { isOutsideType, readWritten } from "./written-name.ts";

const loaderModule = "module";

const loaderNameList = [requireName, builtinLoaderName];

const listingName = "builtinModules";

const testSuffix = ".test.ts";

const isListing = (specifier: AnyJsAstNode) => {
	const imported = readImported(specifier) ?? "";
	return (readPlain(imported) ?? imported) === listingName;
};

const isListingImport = (source: AnyJsAstNode) => {
	const clause = source.parent;
	if (clause?.kind !== "JS_IMPORT_NAMED_CLAUSE") return false;
	const specifierList = clause.namedSpecifiers?.specifiers ?? [];
	return specifierList.length > 0 && specifierList.every(isListing);
};

const findReason = (file: string, node: AnyJsAstNode) => {
	const reference = readReference(node);
	if (reference === undefined) return undefined;
	const { form, name } = reference;
	if (name === undefined) {
		return "write the name of the module as a plain string.";
	}
	if (form === "common" && node.kind === "JS_MODULE_SOURCE") {
		return `do not write ${requireName}. Load a module with an import.`;
	}
	if (stripPrefix(name) !== loaderModule) return undefined;
	if (file.endsWith(testSuffix) && isListingImport(node)) return undefined;
	return `do not import ${name}. Its loaders hide the module that they load.`;
};

export const hiddenModule = defineRule({
	query: referenceQuery,
	run(node, context) {
		const reason = findReason(context.filePath, node);
		if (reason === undefined) return;
		registerDiagnostic(node, "error", `boundaries: ${reason}`);
	},
});

export const writtenLoader = defineRule({
	query: ast(
		"JS_IDENTIFIER_ASSIGNMENT",
		"JS_IDENTIFIER_BINDING",
		"JS_LITERAL_EXPORT_NAME",
		"JS_LITERAL_MEMBER_NAME",
		"JS_NAME",
		"JS_REFERENCE_IDENTIFIER",
		"JS_STRING_LITERAL_EXPRESSION",
		"JS_TEMPLATE_EXPRESSION",
		"TS_STRING_LITERAL_TYPE",
		"TS_TEMPLATE_LITERAL_TYPE",
	),
	run(node) {
		const name = readWritten(node);
		if (!loaderNameList.includes(name)) return;
		registerDiagnostic(
			node,
			"error",
			`boundaries: do not write ${name}. Load a module with an import.`,
		);
	},
});

const functionName = "Function";

export const builtCode = defineRule({
	query: ast(
		"JS_IDENTIFIER_ASSIGNMENT",
		"JS_IDENTIFIER_BINDING",
		"JS_LITERAL_MEMBER_NAME",
		"JS_NAME",
		"JS_REFERENCE_IDENTIFIER",
		"JS_STRING_LITERAL_EXPRESSION",
		"JS_TEMPLATE_EXPRESSION",
	),
	run(node) {
		if (readWritten(node) !== functionName || !isOutsideType(node)) return;
		registerDiagnostic(
			node,
			"error",
			`boundaries: use ${functionName} only in a type. It builds code from text, which loads a module unseen.`,
		);
	},
});
