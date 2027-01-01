import {
	type AnyJsAstNode,
	ast,
	defineRule,
	type JsAstNode,
	nodeKinds,
	registerDiagnostic,
} from "@biomejs/runtime/plugin";

const endingList = ["ss", "us", "is"];

const singularList = [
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
];

const irregularList = [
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
];

const fieldList = [
	"bindings",
	"dependencies",
	"dependents",
	"labels",
	"limits",
	"params",
	"results",
	"tasks",
];

const schemaMethodList = [
	"object",
	"strictObject",
	"looseObject",
	"extend",
	"safeExtend",
];

const memberKindSet = nodeKinds(
	"JS_GETTER_CLASS_MEMBER",
	"JS_METHOD_CLASS_MEMBER",
	"JS_PROPERTY_CLASS_MEMBER",
	"JS_SETTER_CLASS_MEMBER",
	"TS_ENUM_MEMBER",
	"TS_GETTER_SIGNATURE_CLASS_MEMBER",
	"TS_GETTER_SIGNATURE_TYPE_MEMBER",
	"TS_INITIALIZED_PROPERTY_SIGNATURE_CLASS_MEMBER",
	"TS_METHOD_SIGNATURE_CLASS_MEMBER",
	"TS_METHOD_SIGNATURE_TYPE_MEMBER",
	"TS_PROPERTY_SIGNATURE_CLASS_MEMBER",
	"TS_PROPERTY_SIGNATURE_TYPE_MEMBER",
	"TS_SETTER_SIGNATURE_CLASS_MEMBER",
	"TS_SETTER_SIGNATURE_TYPE_MEMBER",
);

const keyKindSet = nodeKinds(
	"JS_GETTER_OBJECT_MEMBER",
	"JS_METHOD_OBJECT_MEMBER",
	"JS_PROPERTY_OBJECT_MEMBER",
	"JS_SETTER_OBJECT_MEMBER",
);

// allow-regex: splits a name into its words
const wordBreak = /[^\p{L}\p{N}]+|(?<=[\p{Ll}\p{N}])(?=\p{Lu})/u;

// allow-regex: splits an uppercase run before the word that follows it
const runBreak = /(?<=\p{Lu})(?=\p{Lu}\p{Ll})/u;

const isPlural = (word: string) =>
	irregularList.includes(word) ||
	(word.endsWith("s") &&
		!endingList.some((ending) => word.endsWith(ending)) &&
		!singularList.includes(word) &&
		!fieldList.includes(word));

const refuseName = (node: JsAstNode, name: string | undefined) => {
	const word = name
		?.split(wordBreak)
		.flatMap((part) => part.split(runBreak))
		.filter((part) => part.length > 1)
		.map((part) => part.toLowerCase())
		.find(isPlural);
	if (word === undefined) return;
	registerDiagnostic(
		node,
		"error",
		`names: ${name} holds the plural word ${word}. Name a collection for what it is, such as taskList, keySet or stateByName.`,
	);
};

const isSchema = (object: AnyJsAstNode | undefined) => {
	const list = object?.parent;
	const call = list?.parent?.parent;
	if (list?.kind !== "JS_CALL_ARGUMENT_LIST") return false;
	if (call?.kind !== "JS_CALL_EXPRESSION") return false;
	const callee = call.callee;
	if (callee?.kind !== "JS_STATIC_MEMBER_EXPRESSION") return false;
	return (
		callee.member?.kind === "JS_NAME" &&
		schemaMethodList.includes(callee.member.valueToken ?? "")
	);
};

const isDeclared = (member: AnyJsAstNode | undefined) =>
	memberKindSet.has(member) ||
	(keyKindSet.has(member) && isSchema(member?.parent?.parent));

export const pluralBinding = defineRule({
	query: ast(
		"JS_IDENTIFIER_BINDING",
		"TS_IDENTIFIER_BINDING",
		"TS_TYPE_PARAMETER_NAME",
	),
	run(node) {
		if (node.parent?.kind === "JS_SHORTHAND_NAMED_IMPORT_SPECIFIER") return;
		const name =
			node.kind === "TS_TYPE_PARAMETER_NAME" ? node.identToken : node.nameToken;
		refuseName(node, name);
	},
});

export const pluralMember = defineRule({
	query: ast(
		"JS_LITERAL_MEMBER_NAME",
		"JS_PRIVATE_CLASS_MEMBER_NAME",
		"TS_LITERAL_ENUM_MEMBER_NAME",
	),
	run(node) {
		if (!isDeclared(node.parent)) return;
		const name =
			node.kind === "JS_PRIVATE_CLASS_MEMBER_NAME" ? node.idToken : node.value;
		refuseName(node, name);
	},
});

export const pluralShorthandKey = defineRule({
	query: ast("JS_SHORTHAND_PROPERTY_OBJECT_MEMBER"),
	run(node) {
		if (!isSchema(node.parent?.parent)) return;
		refuseName(node, node.name?.valueToken);
	},
});

export const pluralTupleLabel = defineRule({
	query: ast("TS_NAMED_TUPLE_TYPE_ELEMENT"),
	run(node) {
		refuseName(node, node.name?.valueToken);
	},
});
