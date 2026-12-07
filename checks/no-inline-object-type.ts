import { ast, defineRule, registerDiagnostic } from "@biomejs/runtime/plugin";

export const noInlineObjectType = defineRule({
	query: ast("TS_OBJECT_TYPE"),
	run(node) {
		registerDiagnostic(
			node,
			"error",
			"An inline object type is forbidden. Declare an interface and use its name.",
		);
	},
});
