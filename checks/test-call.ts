import {
	type AnyJsAstNode,
	type JsAstNode,
	nodeKinds,
	type SemanticModel,
} from "@biomejs/runtime/plugin";
import { readSource } from "./module-reference.ts";
import { findDeclaration } from "./syntax.ts";

export const testModule = "node:test";

const callKindSet = nodeKinds("JS_CALL_EXPRESSION");

export const isTestName = (
	name: AnyJsAstNode | undefined,
	model: SemanticModel,
) => {
	const declaration = findDeclaration(name, model);
	const specifier = declaration?.parent;
	return (
		specifier?.kind === "JS_SHORTHAND_NAMED_IMPORT_SPECIFIER" &&
		declaration?.text === "test" &&
		readSource(specifier) === testModule
	);
};

export const listTestCall = (root: JsAstNode, model: SemanticModel) =>
	root
		.descendants(callKindSet)
		.filter(
			(call) =>
				call.callee?.kind === "JS_IDENTIFIER_EXPRESSION" &&
				isTestName(call.callee.name, model),
		);
