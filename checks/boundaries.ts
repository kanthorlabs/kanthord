import {
	type AnyJsAstNode,
	ast,
	defineRule,
	registerDiagnostic,
} from "@biomejs/runtime/plugin";
import { isLeaving, isPath } from "./module-path.ts";
import {
	readReference,
	referenceQuery,
	stripPrefix,
} from "./module-reference.ts";
import { wrapperKindSet } from "./syntax.ts";
import {
	isOutsideType,
	readNamedExpression,
	readWritten,
} from "./written-name.ts";

const piScope = "@earendil-works/";

const piFolderList = ["src/harness/"];

const processFolderList = ["src/git/", "src/platform/", "src/sandbox/"];

const fileFolderList = ["src/store/", "src/config/"];

const folderListByModule = new Map([
	["child_process", processFolderList],
	["fs", fileFolderList],
	["fs/promises", fileFolderList],
]);

const loaderModule = "module";

const loaderNameList = ["require", "getBuiltinModule"];

const isManifest = (file: string, name: string) =>
	file === "src/command.ts" && name === "../package.json";

const findReason = (file: string, name: string) => {
	if (isPath(name)) {
		return isLeaving({ file, name, folder: "src" }) && !isManifest(file, name)
			? `${name} leaves src/. The program imports only its own code.`
			: undefined;
	}
	if (stripPrefix(name) === loaderModule) {
		return `do not import ${name}. Its loaders hide the module that they load.`;
	}
	const folderList = name.startsWith(piScope)
		? piFolderList
		: folderListByModule.get(stripPrefix(name));
	const isAllowed = folderList?.some((folder) => file.startsWith(folder));
	return isAllowed === false
		? `import ${name} only in ${folderList?.join(" or ")}.`
		: undefined;
};

export const crossedBoundary = defineRule({
	query: referenceQuery,
	run(node, context) {
		const reference = readReference(node);
		if (reference === undefined) return;
		const file = context.filePath.slice(
			context.filePath.lastIndexOf("/src/") + 1,
		);
		const reason =
			reference.name === undefined
				? "write the name of the module as a plain string."
				: findReason(file, reference.name);
		if (reason === undefined) return;
		registerDiagnostic(node, "error", `boundaries: ${reason}`);
	},
});

const isCalled = (expression: AnyJsAstNode | undefined) =>
	expression?.ancestors().find((ancestor) => !wrapperKindSet.has(ancestor))
		?.kind === "JS_CALL_EXPRESSION";

export const renamedLoader = defineRule({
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
		if (isCalled(readNamedExpression(node, name))) return;
		registerDiagnostic(
			node,
			"error",
			`boundaries: use ${name} only as the function of a call. As a string or under another name, it loads a module unseen.`,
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
