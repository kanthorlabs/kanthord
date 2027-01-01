import {
	type AnyJsAstNode,
	ast,
	defineRule,
	type JsAstNode,
	nodeKinds,
	registerDiagnostic,
	type SemanticModel,
} from "@biomejs/runtime/plugin";
import { unwrap } from "./module-reference.ts";
import { findDeclaration } from "./syntax.ts";

const importKindSet = nodeKinds(
	"JS_DEFAULT_IMPORT_SPECIFIER",
	"JS_NAMED_IMPORT_SPECIFIER",
	"JS_NAMESPACE_IMPORT_SPECIFIER",
	"JS_SHORTHAND_NAMED_IMPORT_SPECIFIER",
);

const givingOperatorList = ["=", "&&=", "||=", "??="];

const aliasReason =
	"do not give an imported name another name in a variable or an assignment. No check sees it there. Rename it in the import, as in import { X as Y }.";

const exportReason =
	"do not export an imported name. Import it from the file that declares it.";

const sourceReason =
	"do not export from another module. Import a name from the file that declares it.";

const refuse = (node: JsAstNode, reason: string) => {
	registerDiagnostic(node, "error", `imports: ${reason}`);
};

const isImported = (
	name: AnyJsAstNode | undefined,
	model: SemanticModel,
): name is AnyJsAstNode =>
	importKindSet.has(findDeclaration(name, model)?.parent);

const readAloneName = (expression: AnyJsAstNode | undefined) => {
	const written = unwrap(expression);
	return written?.kind === "JS_IDENTIFIER_EXPRESSION"
		? written.name
		: undefined;
};

const unwrapTarget = (target: AnyJsAstNode | undefined) => {
	let inner = target;
	while (inner !== undefined && "assignment" in inner) inner = inner.assignment;
	return inner;
};

export const importedValue = defineRule({
	query: ast("JS_VARIABLE_DECLARATOR", { semantic: true }),
	run(node, context) {
		if (node.id?.kind !== "JS_IDENTIFIER_BINDING") return;
		const name = readAloneName(node.initializer?.expression);
		if (!isImported(name, context.model)) return;
		refuse(name, aliasReason);
	},
});

export const importedAssignment = defineRule({
	query: ast("JS_ASSIGNMENT_EXPRESSION", { semantic: true }),
	run(node, context) {
		if (!givingOperatorList.includes(node.operatorToken ?? "")) return;
		if (unwrapTarget(node.left)?.kind !== "JS_IDENTIFIER_ASSIGNMENT") return;
		const name = readAloneName(node.right);
		if (!isImported(name, context.model)) return;
		refuse(name, aliasReason);
	},
});

export const exportedSpecifier = defineRule({
	query: ast(
		"JS_EXPORT_NAMED_SHORTHAND_SPECIFIER",
		"JS_EXPORT_NAMED_SPECIFIER",
		{ semantic: true },
	),
	run(node, context) {
		const name =
			node.kind === "JS_EXPORT_NAMED_SPECIFIER" ? node.localName : node.name;
		if (!isImported(name, context.model)) return;
		refuse(name, exportReason);
	},
});

export const exportedExpression = defineRule({
	query: ast(
		"JS_EXPORT_DEFAULT_EXPRESSION_CLAUSE",
		"TS_EXPORT_ASSIGNMENT_CLAUSE",
		{ semantic: true },
	),
	run(node, context) {
		const name = readAloneName(node.expression);
		if (!isImported(name, context.model)) return;
		refuse(name, exportReason);
	},
});

export const exportedSource = defineRule({
	query: ast("JS_EXPORT_FROM_CLAUSE", "JS_EXPORT_NAMED_FROM_CLAUSE"),
	run(node) {
		refuse(node, sourceReason);
	},
});
