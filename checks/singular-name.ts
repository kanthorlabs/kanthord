import {
	type AnyJsAstNode,
	ast,
	defineRule,
	registerDiagnostic,
} from "@biomejs/runtime/plugin";

const exceptionWordSet = new Set(["bindings", "externals", "params"]);

const singularWordSet = new Set([
	"alias",
	"as",
	"atlas",
	"canvas",
	"fs",
	"has",
	"https",
	"js",
	"lens",
	"ms",
	"news",
	"os",
	"series",
	"species",
	"ts",
]);

const singularEnding = /(ss|us|is)$/;

const irregularPluralWordSet = new Set([
	"children",
	"criteria",
	"feet",
	"indices",
	"matrices",
	"media",
	"men",
	"mice",
	"people",
	"teeth",
	"vertices",
	"women",
]);

const schemaMethodSet = new Set([
	"object",
	"strictObject",
	"looseObject",
	"interface",
	"extend",
	"safeExtend",
]);

const wordListOf = (name: string): string[] =>
	name
		.replace(/([a-z0-9])([A-Z])/g, "$1 $2")
		.replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
		.split(/[^A-Za-z0-9]+/)
		.filter((word) => word.length > 1)
		.map((word) => word.toLowerCase());

const isPlural = (word: string): boolean =>
	!exceptionWordSet.has(word) &&
	(irregularPluralWordSet.has(word) ||
		(word.endsWith("s") &&
			!singularEnding.test(word) &&
			!singularWordSet.has(word)));

const isSchemaKey = (member: AnyJsAstNode): boolean => {
	const call = member.parent?.parent?.parent?.parent?.parent;
	if (call?.kind !== "JS_CALL_EXPRESSION") {
		return false;
	}
	const callee = call.callee;
	return (
		callee?.kind === "JS_STATIC_MEMBER_EXPRESSION" &&
		schemaMethodSet.has(callee.member?.text.trim() ?? "")
	);
};

const isDeclaredHere = (node: AnyJsAstNode): boolean => {
	const parentKind = node.parent?.kind ?? "";
	if (node.kind !== "JS_LITERAL_MEMBER_NAME") {
		return parentKind !== "JS_SHORTHAND_NAMED_IMPORT_SPECIFIER";
	}
	if (
		parentKind.endsWith("_TYPE_MEMBER") ||
		parentKind.endsWith("_CLASS_MEMBER")
	) {
		return true;
	}
	return (
		parentKind.endsWith("_OBJECT_MEMBER") &&
		node.parent !== undefined &&
		isSchemaKey(node.parent)
	);
};

export const singularName = defineRule({
	query: ast(
		"JS_IDENTIFIER_BINDING",
		"TS_IDENTIFIER_BINDING",
		"TS_TYPE_PARAMETER_NAME",
		"JS_LITERAL_MEMBER_NAME",
		"JS_PRIVATE_CLASS_MEMBER_NAME",
	),
	run(node) {
		if (!isDeclaredHere(node)) {
			return;
		}
		const name = node.text.trim().replace(/^["']|["']$/g, "");
		const pluralWord = wordListOf(name).find(isPlural);
		if (pluralWord !== undefined) {
			registerDiagnostic(
				node,
				"error",
				`The name "${name}" holds the plural word "${pluralWord}". Use a singular name.`,
			);
		}
	},
});
