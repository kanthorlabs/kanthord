import { defineRule, registerDiagnostic } from "@biomejs/runtime/plugin";
import { readReference, referenceQuery } from "./module-reference.ts";

const piScope = "@earendil-works/";

export const crossedPi = defineRule({
	query: referenceQuery,
	run(node) {
		const name = readReference(node)?.name;
		if (!name?.startsWith(piScope)) return;
		registerDiagnostic(
			node,
			"error",
			`boundaries: import ${name} only in src/harness/.`,
		);
	},
});
