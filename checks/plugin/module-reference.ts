import {
	type AnyJsAstNode,
	ast,
	type JsAstNode,
} from "@biomejs/runtime/plugin";
import { wrapperKindSet } from "./syntax.ts";

type ModuleReference = {
	form: "static" | "re-export" | "import" | "common" | "builtin";
	name: string | undefined;
};

const quoteList = ['"', "'"];

export const requireName = ["requ", "ire"].join("");

export const builtinLoaderName = ["getBuiltin", "Module"].join("");

export const wholeClauseList = [
	"JS_IMPORT_COMBINED_CLAUSE",
	"JS_IMPORT_DEFAULT_CLAUSE",
	"JS_IMPORT_NAMESPACE_CLAUSE",
];

export const referenceQuery = ast(
	"JS_CALL_EXPRESSION",
	"JS_IMPORT_CALL_EXPRESSION",
	"JS_MODULE_SOURCE",
	"TS_IMPORT_TYPE",
);

export const readPlain = (text: string | undefined) =>
	quoteList.includes(text?.[0] ?? "") && !text?.includes("\\")
		? text?.slice(1, -1)
		: undefined;

export const stripPrefix = (name: string) =>
	name.startsWith("node:") ? name.slice("node:".length) : name;

const readString = (node: AnyJsAstNode | undefined) => {
	if (node?.kind === "JS_STRING_LITERAL_EXPRESSION") {
		return readPlain(node.valueToken);
	}
	return node?.kind === "TS_STRING_LITERAL_TYPE"
		? readPlain(node.literalToken)
		: undefined;
};

export const unwrap = (node: AnyJsAstNode | undefined) => {
	let inner = node;
	while (wrapperKindSet.has(inner)) inner = inner.expression;
	return inner;
};

export const readMember = (node: AnyJsAstNode | undefined) => {
	if (node?.kind === "JS_STATIC_MEMBER_EXPRESSION") return node.member?.text;
	return node?.kind === "JS_COMPUTED_MEMBER_EXPRESSION"
		? readString(node.member)
		: undefined;
};

const readCallForm = (callee: AnyJsAstNode | undefined) => {
	const name =
		callee?.kind === "JS_IDENTIFIER_EXPRESSION"
			? callee.name?.valueToken
			: readMember(callee);
	if (name === builtinLoaderName) return "builtin";
	return name === requireName ? "common" : undefined;
};

const readSourceForm = (parent: AnyJsAstNode | undefined) => {
	switch (parent?.kind) {
		case "TS_EXTERNAL_MODULE_DECLARATION":
			return undefined;
		case "TS_EXTERNAL_MODULE_REFERENCE":
			return "common";
		case "JS_EXPORT_FROM_CLAUSE":
		case "JS_EXPORT_NAMED_FROM_CLAUSE":
			return "re-export";
		default:
			return "static";
	}
};

export const readReference = (
	node: AnyJsAstNode,
): ModuleReference | undefined => {
	switch (node.kind) {
		case "JS_MODULE_SOURCE": {
			const form = readSourceForm(node.parent);
			return form && { form, name: readPlain(node.valueToken) };
		}
		case "JS_IMPORT_CALL_EXPRESSION":
			return {
				form: "import",
				name: readString(node.arguments?.args[0]),
			};
		case "TS_IMPORT_TYPE":
			return {
				form: "import",
				name: readString(node.arguments?.argument),
			};
		case "JS_CALL_EXPRESSION": {
			const form = readCallForm(unwrap(node.callee));
			return form && { form, name: readString(node.arguments?.args[0]) };
		}
		default:
			return undefined;
	}
};

export const readImported = (specifier: AnyJsAstNode) => {
	switch (specifier.kind) {
		case "JS_SHORTHAND_NAMED_IMPORT_SPECIFIER":
			return specifier.localName?.text;
		case "JS_NAMED_IMPORT_SPECIFIER":
			return specifier.name?.text;
		case "JS_EXPORT_NAMED_FROM_SPECIFIER":
			return specifier.sourceName?.text;
		default:
			return undefined;
	}
};

export const readSource = (specifier: JsAstNode) => {
	const clause = specifier
		.ancestors()
		.find((ancestor) => "source" in ancestor && ancestor.source !== undefined);
	const source = clause && "source" in clause ? clause.source : undefined;
	return source?.kind === "JS_MODULE_SOURCE"
		? readPlain(source.valueToken)
		: undefined;
};
