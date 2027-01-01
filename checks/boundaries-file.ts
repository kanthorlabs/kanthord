import { defineRule, registerDiagnostic } from "@biomejs/runtime/plugin";
import {
	readReference,
	referenceQuery,
	stripPrefix,
} from "./module-reference.ts";

const moduleList = ["fs", "fs/promises"];

export const crossedFile = defineRule({
	query: referenceQuery,
	run(node) {
		const name = readReference(node)?.name;
		if (name === undefined || !moduleList.includes(stripPrefix(name))) return;
		registerDiagnostic(
			node,
			"error",
			`boundaries: import ${name} only in src/store/, src/config/, checks/, e2e/support/, .agents/eval/ or the scripts/ folder of a skill.`,
		);
	},
});
