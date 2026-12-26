import { type AnyJsAstNode, nodeKinds } from "@biomejs/runtime/plugin";
import { readMember, readPlain } from "./module-reference.ts";

const templateKindSet = nodeKinds(
	"JS_TEMPLATE_EXPRESSION",
	"TS_TEMPLATE_LITERAL_TYPE",
);

export const readWritten = (node: AnyJsAstNode) =>
	templateKindSet.has(node)
		? node.elements.map((element) => element.text).join("")
		: (readPlain(node.text) ?? node.text);

export const readNamedExpression = (node: AnyJsAstNode, name: string) => {
	const parent = node.parent;
	if (node.kind === "JS_REFERENCE_IDENTIFIER") {
		return parent?.kind === "JS_IDENTIFIER_EXPRESSION" ? parent : undefined;
	}
	return readMember(parent) === name ? parent : undefined;
};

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

export const isOutsideType = (node: AnyJsAstNode) => {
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
