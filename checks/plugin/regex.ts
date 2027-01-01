import {
	type AnyJsAstNode,
	ast,
	defineRule,
	registerDiagnostic,
} from "@biomejs/runtime/plugin";
import { readMember, unwrap } from "./module-reference.ts";
import {
	callKindSet,
	findUser,
	readRegexUse,
	regexName,
} from "./regex-marker.ts";
import {
	isOutsideType,
	readNamedExpression,
	readWritten,
} from "./written-name.ts";

export const noRegex = defineRule({
	query: ast("JS_MODULE", "JS_SCRIPT", "TS_DECLARATION_MODULE"),
	run(root, context) {
		const { isTest, refusedList } = readRegexUse(root, context.filePath);
		const message = isTest
			? "regex: do not use a regular expression in a test. Compare text with a string method."
			: "regex: use a string method, or write // allow-regex: <reason> on the line above the expression.";
		refusedList.forEach((node) => {
			registerDiagnostic(node, "error", message);
		});
	},
});

const isKeptName = (expression: AnyJsAstNode) => {
	const user = findUser(expression);
	if (callKindSet.has(user)) return true;
	if (user?.kind === "JS_INSTANCEOF_EXPRESSION") {
		const right = unwrap(user.right)?.text;
		return right === unwrap(expression)?.text;
	}
	return readMember(user) !== undefined;
};

export const renamedRegex = defineRule({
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
		if (readWritten(node) !== regexName || !isOutsideType(node)) return;
		const expression = readNamedExpression(node, regexName);
		if (expression !== undefined && isKeptName(expression)) return;
		registerDiagnostic(
			node,
			"error",
			`regex: use ${regexName} only as the function of a call, after instanceof, before a member or as a type. Under another name, it builds an expression unseen.`,
		);
	},
});
