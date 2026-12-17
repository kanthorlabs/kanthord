import {
	type AnyJsAstNode,
	ast,
	defineRule,
	registerDiagnostic,
} from "@biomejs/runtime/plugin";
import { isDigit, isLower, isUpper } from "./text.ts";

const exceptionWordSet = new Set([
	"bindings",
	"errors",
	"externals",
	"ids",
	"mounts",
	"params",
	"results",
	"tests",
	"variables",
]);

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

const singularEndingList = ["ss", "us", "is"];

const wordSeparator = " ";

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

const isWordStart = (
	characterList: readonly string[],
	position: number,
): boolean => {
	const previous = characterList[position - 1] ?? "";
	const next = characterList[position + 1] ?? "";
	return (
		isUpper(characterList[position] ?? "") &&
		(isLower(previous) ||
			isDigit(previous) ||
			(isUpper(previous) && isLower(next)))
	);
};

const isWordPart = (character: string): boolean =>
	isUpper(character) || isLower(character) || isDigit(character);

const wordListOf = (name: string): string[] => {
	const characterList = [...name];
	const pieceList = characterList.map((character, position) => {
		const part = isWordPart(character) ? character : "";
		const isBreak = part === "" || isWordStart(characterList, position);
		return isBreak ? `${wordSeparator}${part}` : part;
	});
	return pieceList
		.join("")
		.split(wordSeparator)
		.filter((word) => word.length > 1)
		.map((word) => word.toLowerCase());
};

const stripQuote = (text: string): string => {
	const quote = text.charAt(0);
	const isQuoted =
		text.length > 1 && (quote === '"' || quote === "'") && text.endsWith(quote);
	return isQuoted ? text.slice(1, -1) : text;
};

const isPlural = (word: string): boolean =>
	!exceptionWordSet.has(word) &&
	(irregularPluralWordSet.has(word) ||
		(word.endsWith("s") &&
			!singularEndingList.some((ending) => word.endsWith(ending)) &&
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
		const name = stripQuote(node.text.trim());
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
