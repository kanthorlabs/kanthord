import { defineRule, registerDiagnostic } from "@biomejs/runtime/plugin";
import { isLeaving, isPath } from "./module-path.ts";
import { readReference, referenceQuery } from "./module-reference.ts";

const isManifest = (file: string, name: string) =>
	file === "src/command.ts" && name === "../package.json";

export const crossedBoundary = defineRule({
	query: referenceQuery,
	run(node, context) {
		const name = readReference(node)?.name;
		if (name === undefined || !isPath(name)) return;
		const file = context.filePath.slice(
			context.filePath.lastIndexOf("/src/") + 1,
		);
		if (!isLeaving({ file, name, folder: "src" })) return;
		if (isManifest(file, name)) return;
		registerDiagnostic(
			node,
			"error",
			`boundaries: ${name} leaves src/. The program imports only its own code.`,
		);
	},
});
