import {
	type AnyJsAstNode,
	type AnyJsImportClause,
	type JsModule,
	type JsScript,
	nodeKinds,
} from "@biomejs/runtime/plugin";

export interface RunnerImport {
	name: string;
	localName: string;
	node: AnyJsAstNode;
}

export const defaultName = "default";
export const namespaceName = "*";

const runnerModule = "node:test";
const importKindSet = nodeKinds("JS_IMPORT");

export const textOf = (node: AnyJsAstNode | undefined): string =>
	node?.text.trim() ?? "";

const importListOf = (node: AnyJsAstNode | undefined): RunnerImport[] => {
	switch (node?.kind) {
		case "JS_DEFAULT_IMPORT_SPECIFIER":
			return [{ name: defaultName, localName: textOf(node.localName), node }];
		case "JS_NAMESPACE_IMPORT_SPECIFIER":
			return [{ name: namespaceName, localName: textOf(node.localName), node }];
		case "JS_SHORTHAND_NAMED_IMPORT_SPECIFIER":
			return [
				{
					name: textOf(node.localName),
					localName: textOf(node.localName),
					node,
				},
			];
		case "JS_NAMED_IMPORT_SPECIFIER":
			return [
				{ name: textOf(node.name), localName: textOf(node.localName), node },
			];
		case "JS_NAMED_IMPORT_SPECIFIERS":
			return node.specifiers.flatMap(importListOf);
		default:
			return [];
	}
};

const partListOf = (
	clause: AnyJsImportClause,
): (AnyJsAstNode | undefined)[] => {
	switch (clause.kind) {
		case "JS_IMPORT_DEFAULT_CLAUSE":
			return [clause.defaultSpecifier];
		case "JS_IMPORT_NAMESPACE_CLAUSE":
			return [clause.namespaceSpecifier];
		case "JS_IMPORT_NAMED_CLAUSE":
			return [clause.namedSpecifiers];
		case "JS_IMPORT_COMBINED_CLAUSE":
			return [clause.defaultSpecifier, clause.specifier];
		default:
			return [];
	}
};

export const moduleImportListOf = (
	root: JsModule | JsScript,
	isModule: (name: string) => boolean,
): RunnerImport[] =>
	root.descendants(importKindSet).flatMap((declaration) => {
		const clause = declaration.importClause;
		const isMatch = isModule(textOf(clause?.source).slice(1, -1));
		return clause !== undefined && isMatch
			? partListOf(clause).flatMap(importListOf)
			: [];
	});

export const runnerImportListOf = (root: JsModule | JsScript): RunnerImport[] =>
	moduleImportListOf(root, (name) => name === runnerModule);
