import {
	type AnyJsAstNode,
	ast,
	defineRule,
	type JsModule,
	type JsScript,
	nodeKinds,
	registerDiagnostic,
} from "@biomejs/runtime/plugin";
import { moduleImportListOf, namespaceName, textOf } from "./runner.ts";

interface Door {
	name: string;
	node: AnyJsAstNode;
}

interface Verifier {
	body: AnyJsAstNode;
	zodNameSet: Set<string>;
}

const defaultName = "default";
const constructorName = "constructor";
const anonymousName = "(anonymous)";
const testFileEnding = ".test.ts";
const parseNameSet = new Set(["parse", "safeParse"]);
const zodModule = "zod";
const zodName = "z";
const valuePosition = 1;
const privateModifier = "private";
const doorMessage =
	"A public door verifies its input. The first use of each parameter of an exported function, or of a public or protected method, is the second argument of `z.parse(<schema>, <value>)` or `z.safeParse(<schema>, <value>)`, alone or inside an object or an array, where `z` is imported from `zod`. Only a function that is not exported and a `#private` or `private` method trust their parameters.";

const functionKindSet = nodeKinds(
	"JS_ARROW_FUNCTION_EXPRESSION",
	"JS_FUNCTION_EXPRESSION",
);
const classKindSet = nodeKinds(
	"JS_CLASS_DECLARATION",
	"JS_CLASS_EXPRESSION",
	"JS_CLASS_EXPORT_DEFAULT_DECLARATION",
);
const useKindSet = nodeKinds(
	"JS_REFERENCE_IDENTIFIER",
	"JS_IDENTIFIER_ASSIGNMENT",
);
const holderKindSet = nodeKinds(
	"JS_IDENTIFIER_EXPRESSION",
	"JS_SHORTHAND_PROPERTY_OBJECT_MEMBER",
	"JS_PROPERTY_OBJECT_MEMBER",
	"JS_OBJECT_MEMBER_LIST",
	"JS_OBJECT_EXPRESSION",
	"JS_ARRAY_ELEMENT_LIST",
	"JS_ARRAY_EXPRESSION",
	"JS_SPREAD",
	"JS_PARENTHESIZED_EXPRESSION",
	"TS_AS_EXPRESSION",
	"TS_SATISFIES_EXPRESSION",
	"TS_NON_NULL_ASSERTION_EXPRESSION",
);

const isFunction = (node: AnyJsAstNode | undefined): boolean =>
	node !== undefined && functionKindSet.has(node);

const functionDoorListOf = (node: AnyJsAstNode | undefined): Door[] => {
	switch (node?.kind) {
		case "JS_FUNCTION_DECLARATION":
			return [{ name: textOf(node.id), node }];
		case "JS_FUNCTION_EXPORT_DEFAULT_DECLARATION":
			return [{ name: defaultName, node }];
		case "JS_VARIABLE_STATEMENT":
			return functionDoorListOf(node.declaration);
		case "JS_VARIABLE_DECLARATION_CLAUSE":
			return functionDoorListOf(node.declaration);
		case "JS_VARIABLE_DECLARATION":
			return node.declarators.flatMap((declarator) =>
				isFunction(declarator.initializer?.expression)
					? [
							{
								name: textOf(declarator.id),
								node: declarator.initializer?.expression ?? declarator,
							},
						]
					: [],
			);
		default:
			return [];
	}
};

const exportedNameListOf = (node: AnyJsAstNode | undefined): string[] => {
	switch (node?.kind) {
		case "JS_EXPORT_NAMED_CLAUSE":
			return node.specifiers.map((specifier) =>
				textOf(
					specifier.kind === "JS_EXPORT_NAMED_SPECIFIER"
						? specifier.localName
						: specifier.name,
				),
			);
		case "JS_EXPORT_DEFAULT_EXPRESSION_CLAUSE":
			return node.expression?.kind === "JS_IDENTIFIER_EXPRESSION"
				? [textOf(node.expression)]
				: [];
		default:
			return [];
	}
};

const exportedDoorListOf = (node: AnyJsAstNode | undefined): Door[] => {
	switch (node?.kind) {
		case "JS_EXPORT_DEFAULT_DECLARATION_CLAUSE":
			return functionDoorListOf(node.declaration);
		case "JS_EXPORT_DEFAULT_EXPRESSION_CLAUSE":
			return isFunction(node.expression) && node.expression !== undefined
				? [{ name: defaultName, node: node.expression }]
				: [];
		default:
			return functionDoorListOf(node);
	}
};

const isPrivate = (member: AnyJsAstNode): boolean => {
	const hasPrivateName =
		"name" in member && member.name?.kind === "JS_PRIVATE_CLASS_MEMBER_NAME";
	const hasPrivateModifier =
		"modifiers" in member &&
		[...member.modifiers].some(
			(modifier) =>
				modifier.kind === "TS_ACCESSIBILITY_MODIFIER" &&
				textOf(modifier) === privateModifier,
		);
	return hasPrivateName || hasPrivateModifier;
};

const memberNodeOf = (member: AnyJsAstNode): AnyJsAstNode | undefined => {
	switch (member.kind) {
		case "JS_METHOD_CLASS_MEMBER":
		case "JS_CONSTRUCTOR_CLASS_MEMBER":
		case "JS_SETTER_CLASS_MEMBER":
			return member;
		case "JS_PROPERTY_CLASS_MEMBER":
			return isFunction(member.value?.expression)
				? member.value?.expression
				: undefined;
		default:
			return undefined;
	}
};

const memberNameOf = (member: AnyJsAstNode): string =>
	member.kind === "JS_CONSTRUCTOR_CLASS_MEMBER" || !("name" in member)
		? constructorName
		: textOf(member.name);

const classNameOf = (node: AnyJsAstNode): string =>
	"id" in node && node.id !== undefined ? textOf(node.id) : anonymousName;

const methodDoorListOf = (node: AnyJsAstNode): Door[] => {
	if (!("members" in node)) {
		return [];
	}
	const className = classNameOf(node);
	return [...node.members].flatMap((member) => {
		const memberNode = memberNodeOf(member);
		return memberNode === undefined || isPrivate(member)
			? []
			: [{ name: `${className}.${memberNameOf(member)}`, node: memberNode }];
	});
};

const doorListOf = (root: JsModule | JsScript): Door[] => {
	const itemList = root.kind === "JS_MODULE" ? [...root.items] : [];
	const exportedNameSet = new Set(
		itemList.flatMap((item) =>
			item.kind === "JS_EXPORT" ? exportedNameListOf(item.exportClause) : [],
		),
	);
	return [
		...itemList.flatMap((item) =>
			item.kind === "JS_EXPORT"
				? exportedDoorListOf(item.exportClause)
				: functionDoorListOf(item).filter((door) =>
						exportedNameSet.has(door.name),
					),
		),
		...root.descendants(classKindSet).flatMap(methodDoorListOf),
	];
};

const parameterListOf = (node: AnyJsAstNode): AnyJsAstNode[] => {
	switch (node.kind) {
		case "JS_SETTER_CLASS_MEMBER":
			return node.parameter === undefined ? [] : [node.parameter];
		case "JS_CONSTRUCTOR_CLASS_MEMBER":
			return [...(node.parameters?.parameters ?? [])];
		case "JS_ARROW_FUNCTION_EXPRESSION":
			return node.parameters?.kind === "JS_PARAMETERS"
				? [...node.parameters.items]
				: [...(node.parameters === undefined ? [] : [node.parameters])];
		case "JS_FUNCTION_DECLARATION":
		case "JS_FUNCTION_EXPRESSION":
		case "JS_FUNCTION_EXPORT_DEFAULT_DECLARATION":
		case "JS_METHOD_CLASS_MEMBER":
			return [...(node.parameters?.items ?? [])];
		default:
			return [];
	}
};

const bindingOf = (parameter: AnyJsAstNode): AnyJsAstNode | undefined => {
	switch (parameter.kind) {
		case "JS_FORMAL_PARAMETER":
		case "JS_REST_PARAMETER":
			return parameter.binding;
		case "TS_PROPERTY_PARAMETER":
			return parameter.formalParameter?.kind === "JS_FORMAL_PARAMETER"
				? parameter.formalParameter.binding
				: undefined;
		default:
			return parameter;
	}
};

const parameterNameOf = (parameter: AnyJsAstNode): string | undefined => {
	const binding = bindingOf(parameter);
	return binding?.kind === "JS_IDENTIFIER_BINDING"
		? textOf(binding)
		: undefined;
};

const bodyOf = (node: AnyJsAstNode): AnyJsAstNode | undefined =>
	"body" in node ? node.body : undefined;

const zodNameSetOf = (root: JsModule | JsScript): Set<string> =>
	new Set(
		moduleImportListOf(root, (name) => name === zodModule)
			.filter(
				(zodImport) =>
					zodImport.name === zodName || zodImport.name === namespaceName,
			)
			.map((zodImport) => zodImport.localName),
	);

const isParseCall = (
	node: AnyJsAstNode | undefined,
	zodNameSet: Set<string>,
): boolean => {
	const callee = node?.kind === "JS_CALL_EXPRESSION" ? node.callee : undefined;
	return (
		callee?.kind === "JS_STATIC_MEMBER_EXPRESSION" &&
		parseNameSet.has(textOf(callee.member)) &&
		callee.object?.kind === "JS_IDENTIFIER_EXPRESSION" &&
		zodNameSet.has(textOf(callee.object))
	);
};

const isParsed = (use: AnyJsAstNode, zodNameSet: Set<string>): boolean => {
	let node = use;
	while (node.parent !== undefined && holderKindSet.has(node.parent)) {
		node = node.parent;
	}
	const argumentList = node.parent;
	return (
		argumentList?.kind === "JS_CALL_ARGUMENT_LIST" &&
		textOf(argumentList.children()[valuePosition]) === textOf(node) &&
		isParseCall(argumentList.parent?.parent, zodNameSet)
	);
};

const isVerified = (parameter: AnyJsAstNode, verifier: Verifier): boolean => {
	if (parameter.kind === "TS_THIS_PARAMETER") {
		return true;
	}
	const name = parameterNameOf(parameter);
	if (name === undefined) {
		return false;
	}
	const firstUse = verifier.body
		.descendants(useKindSet)
		.find((use) => textOf(use) === name);
	return firstUse === undefined || isParsed(firstUse, verifier.zodNameSet);
};

const refusalListOf = (door: Door, zodNameSet: Set<string>): Door[] => {
	const body = bodyOf(door.node);
	if (body === undefined) {
		return [];
	}
	return parameterListOf(door.node)
		.filter((parameter) => !isVerified(parameter, { body, zodNameSet }))
		.map((parameter) => ({ name: door.name, node: parameter }));
};

export const inputCheck = defineRule({
	query: ast("JS_MODULE", "JS_SCRIPT"),
	run(root, context) {
		if (context.filePath.endsWith(testFileEnding)) {
			return;
		}
		const zodNameSet = zodNameSetOf(root);
		const refusalList = doorListOf(root).flatMap((door) =>
			refusalListOf(door, zodNameSet),
		);
		for (const refusal of refusalList) {
			registerDiagnostic(
				refusal.node,
				"error",
				`\`${refusal.name}\` does not verify this parameter. ${doorMessage}`,
			);
		}
	},
});
