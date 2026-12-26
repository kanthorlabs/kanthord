import {
	type AnyJsAstNode,
	ast,
	defineRule,
	nodeKinds,
	registerDiagnostic,
} from "@biomejs/runtime/plugin";
import { isLeaving, isPath } from "./module-path.ts";
import {
	readMember,
	readPlain,
	readReference,
	referenceQuery,
	stripPrefix,
} from "./module-reference.ts";
import { wrapperKindSet } from "./syntax.ts";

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

const readNamedExpression = (node: AnyJsAstNode, name: string) => {
	const parent = node.parent;
	if (node.kind === "JS_REFERENCE_IDENTIFIER") {
		return parent?.kind === "JS_IDENTIFIER_EXPRESSION" ? parent : undefined;
	}
	return readMember(parent) === name ? parent : undefined;
};

const isCalled = (expression: AnyJsAstNode | undefined) =>
	expression?.ancestors().find((ancestor) => !wrapperKindSet.has(ancestor))
		?.kind === "JS_CALL_EXPRESSION";

const templateKindSet = nodeKinds(
	"JS_TEMPLATE_EXPRESSION",
	"TS_TEMPLATE_LITERAL_TYPE",
);

const readWritten = (node: AnyJsAstNode) =>
	templateKindSet.has(node)
		? node.elements.map((element) => element.text).join("")
		: (readPlain(node.text) ?? node.text);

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

const typeNameKindSet = nodeKinds(
	"TS_QUALIFIED_NAME",
	"TS_REFERENCE_TYPE",
	"TS_TYPEOF_TYPE",
);

const shorthandPatternKindSet = nodeKinds(
	"JS_OBJECT_ASSIGNMENT_PATTERN_SHORTHAND_PROPERTY",
	"JS_OBJECT_BINDING_PATTERN_SHORTHAND_PROPERTY",
);

const keyedPatternKindSet = nodeKinds(
	"JS_OBJECT_ASSIGNMENT_PATTERN_PROPERTY",
	"JS_OBJECT_BINDING_PATTERN_PROPERTY",
);

const computedKindSet = nodeKinds(
	"JS_COMPUTED_MEMBER_ASSIGNMENT",
	"JS_COMPUTED_MEMBER_EXPRESSION",
);

const isStringKey = (node: AnyJsAstNode) => {
	const parent = node.parent;
	if (parent?.kind === "JS_COMPUTED_MEMBER_NAME") {
		return keyedPatternKindSet.has(parent.parent);
	}
	return computedKindSet.has(parent) && parent.member?.text === node.text;
};

const isOutsideType = (node: AnyJsAstNode) => {
	switch (node.kind) {
		case "JS_NAME":
		case "JS_REFERENCE_IDENTIFIER":
			return !typeNameKindSet.has(node.parent);
		case "JS_IDENTIFIER_ASSIGNMENT":
			return true;
		case "JS_IDENTIFIER_BINDING":
			return shorthandPatternKindSet.has(node.parent);
		case "JS_LITERAL_MEMBER_NAME":
			return keyedPatternKindSet.has(node.parent);
		default:
			return isStringKey(node);
	}
};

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
