import {
	type AnyJsAstNode,
	ast,
	defineRule,
	type JsAstNode,
	registerDiagnostic,
} from "@biomejs/runtime/plugin";
import { readKey } from "./member.ts";
import {
	readImported,
	readMember,
	readPlain,
	readReference,
	readSource,
	referenceQuery,
	wholeClauseList,
} from "./module-reference.ts";
import { isTestName, listTestCall, testModule } from "./test-call.ts";

const hiddenImportList = [
	"default",
	"describe",
	"it",
	"only",
	"skip",
	"suite",
	"todo",
];

const hiddenMemberList = ["only", "skip", "todo"];

const hiddenKeyList = [...hiddenMemberList, "test"];

const hiddenOptionList = [...hiddenMemberList, "expectFailure"];

const functionList = ["JS_ARROW_FUNCTION_EXPRESSION", "JS_FUNCTION_EXPRESSION"];

const refuse = (node: JsAstNode, reason: string) => {
	registerDiagnostic(node, "error", `test-order: ${reason}`);
};

const findTitleReason = (title: AnyJsAstNode | undefined, index: number) => {
	if (title?.kind !== "JS_STRING_LITERAL_EXPRESSION") {
		return "write the title of the test as a plain string.";
	}
	const isEdge = title.valueToken?.slice(1).startsWith("edge:");
	if (index === 0 && isEdge) {
		return "the first test of a file is its happy case. Its title does not start with edge:.";
	}
	return index > 0 && !isEdge
		? "a file has one happy case, its first test. Start every other title with edge:."
		: undefined;
};

const isPlainOption = (member: AnyJsAstNode | undefined) => {
	if (member?.kind === "JS_SHORTHAND_PROPERTY_OBJECT_MEMBER") {
		return !hiddenOptionList.includes(member.name?.text ?? "");
	}
	if (member?.kind !== "JS_PROPERTY_OBJECT_MEMBER") return false;
	if (member.name?.kind !== "JS_LITERAL_MEMBER_NAME") return false;
	const name = member.name.value ?? "";
	return !hiddenOptionList.includes(readPlain(name) ?? name);
};

const isPlainShape = (argumentList: readonly (AnyJsAstNode | undefined)[]) => {
	const [, ...restList] = argumentList;
	const body = restList.pop();
	const [option] = restList;
	if (!functionList.includes(body?.kind ?? "")) return false;
	if (restList.length === 0) return true;
	return (
		restList.length === 1 &&
		option?.kind === "JS_OBJECT_EXPRESSION" &&
		option.members.every(isPlainOption)
	);
};

const isTopLevel = (call: JsAstNode) => {
	const parent = call.parent;
	const statement =
		parent?.kind === "JS_AWAIT_EXPRESSION" ? parent.parent : parent;
	return (
		statement?.kind === "JS_EXPRESSION_STATEMENT" &&
		statement.parent?.parent?.kind === "JS_MODULE"
	);
};

export const testOrder = defineRule({
	query: ast("JS_MODULE", { semantic: true }),
	run(root, context) {
		const callList = listTestCall(root, context.model);
		if (callList.length === 0) {
			refuse(root, "the file has no test. Add its happy case.");
		}
		callList.forEach((call, index) => {
			const argumentList = call.arguments?.args ?? [];
			const reason = findTitleReason(argumentList[0], index);
			if (reason !== undefined) refuse(call, reason);
		});
		callList
			.filter((call) => !isTopLevel(call))
			.forEach((call) => {
				refuse(call, "declare the test at the top level of the file.");
			});
		callList
			.filter((call) => !isPlainShape(call.arguments?.args ?? []))
			.forEach((call) => {
				refuse(
					call,
					"write test(<title>, <function>), with an object of options between them when you need one. Do not use skip, only, todo or expectFailure.",
				);
			});
	},
});

export const testAlias = defineRule({
	query: ast("JS_REFERENCE_IDENTIFIER", { semantic: true }),
	run(node, context) {
		if (!isTestName(node, context.model)) return;
		if (node.parent?.parent?.kind === "JS_CALL_EXPRESSION") return;
		refuse(node, "only call test. Do not pass it on or use a member of it.");
	},
});

export const testWholeModule = defineRule({
	query: referenceQuery,
	run(node) {
		const reference = readReference(node);
		if (reference?.name !== testModule || node.kind === "TS_IMPORT_TYPE")
			return;
		const isNamed =
			reference.form === "static" &&
			!wholeClauseList.includes(node.parent?.kind ?? "");
		if (isNamed) return;
		refuse(node, `import test of ${testModule} by its name.`);
	},
});

export const testImportName = defineRule({
	query: ast(
		"JS_NAMED_IMPORT_SPECIFIER",
		"JS_SHORTHAND_NAMED_IMPORT_SPECIFIER",
	),
	run(node) {
		if (readSource(node) !== testModule) return;
		const imported = readImported(node) ?? "";
		const name = readPlain(imported) ?? imported;
		const isRenamed =
			name === "test" && node.kind === "JS_NAMED_IMPORT_SPECIFIER";
		if (!isRenamed && !hiddenImportList.includes(name)) return;
		refuse(node, `import test of ${testModule} by its own name, not ${name}.`);
	},
});

export const testHiddenMember = defineRule({
	query: ast("JS_COMPUTED_MEMBER_EXPRESSION", "JS_STATIC_MEMBER_EXPRESSION"),
	run(node) {
		const member = readMember(node) ?? "";
		const isSubtest =
			member === "test" && node.parent?.kind === "JS_CALL_EXPRESSION";
		if (!isSubtest && !hiddenMemberList.includes(member)) return;
		refuse(node, `do not use ${member}. It hides a test from this check.`);
	},
});

export const testHiddenBinding = defineRule({
	query: ast(
		"JS_OBJECT_BINDING_PATTERN_PROPERTY",
		"JS_OBJECT_BINDING_PATTERN_SHORTHAND_PROPERTY",
	),
	run(node) {
		const key = readKey(node) ?? "";
		if (!hiddenKeyList.includes(key)) return;
		refuse(node, `do not take ${key} out. It hides a test from this check.`);
	},
});
