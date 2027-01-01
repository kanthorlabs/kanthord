import { defineRule, registerDiagnostic } from "@biomejs/runtime/plugin";
import {
	readReference,
	referenceQuery,
	stripPrefix,
} from "./module-reference.ts";

export const crossedProcess = defineRule({
	query: referenceQuery,
	run(node) {
		const name = readReference(node)?.name;
		if (name === undefined || stripPrefix(name) !== "child_process") return;
		registerDiagnostic(
			node,
			"error",
			`boundaries: import ${name} only in src/git/, src/platform/, src/sandbox/, checks/process/, e2e/support/process/, .agents/eval/ or the scripts/ folder of a skill.`,
		);
	},
});
