import { ast, defineRule, registerDiagnostic } from "@biomejs/runtime/plugin";
import { isPassedToCall } from "./function-kind.ts";

const limit = 3;

export const parameterLimit = defineRule({
	query: ast("JS_PARAMETERS", "JS_CONSTRUCTOR_PARAMETERS"),
	run(node) {
		const list = node.kind === "JS_PARAMETERS" ? node.items : node.parameters;
		if (list.length <= limit || isPassedToCall(node.parent)) return;
		registerDiagnostic(
			node,
			"error",
			`parameters: take at most ${limit} parameters. Pass an object with a named type.`,
		);
	},
});

export const namedObjectType = defineRule({
	query: ast("TS_OBJECT_TYPE"),
	run(node) {
		if (node.parent?.kind === "TS_TYPE_ALIAS_DECLARATION") return;
		registerDiagnostic(
			node,
			"error",
			"parameters: name the object type with type <Name> = and use the name.",
		);
	},
});
