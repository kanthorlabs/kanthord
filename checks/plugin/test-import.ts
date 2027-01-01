import { defineRule, registerDiagnostic } from "@biomejs/runtime/plugin";
import { readReference, referenceQuery } from "./module-reference.ts";
import { testModule } from "./test-call.ts";

const testSuffix = ".test.ts";

const findReason = (file: string, name: string | undefined) => {
	if (name?.endsWith(testSuffix)) {
		return `do not import ${name}. A test file runs on its own, and nothing loads it.`;
	}
	return name === testModule && !file.endsWith(testSuffix)
		? `import ${testModule} only in a *${testSuffix} file.`
		: undefined;
};

export const outsideTest = defineRule({
	query: referenceQuery,
	run(node, context) {
		const reason = findReason(context.filePath, readReference(node)?.name);
		if (reason === undefined) return;
		registerDiagnostic(node, "error", `test-order: ${reason}`);
	},
});
