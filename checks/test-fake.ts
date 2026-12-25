import {
	ast,
	defineRule,
	type JsAstNode,
	registerDiagnostic,
} from "@biomejs/runtime/plugin";
import { readKey } from "./member.ts";
import { isLeaving, isPath } from "./module-path.ts";
import {
	readImported,
	readMember,
	readPlain,
	readReference,
	readSource,
	referenceQuery,
} from "./module-reference.ts";
import { testModule } from "./test-call.ts";

const mockReason =
	"do not mock. Run the real code, or fake an external system.";

const refuse = (node: JsAstNode, reason: string) => {
	registerDiagnostic(node, "error", `test-fake: ${reason}`);
};

export const mockImport = defineRule({
	query: ast(
		"JS_EXPORT_NAMED_FROM_SPECIFIER",
		"JS_NAMED_IMPORT_SPECIFIER",
		"JS_SHORTHAND_NAMED_IMPORT_SPECIFIER",
	),
	run(node) {
		if (readSource(node) !== testModule) return;
		const imported = readImported(node) ?? "";
		if ((readPlain(imported) ?? imported) !== "mock") return;
		refuse(node, mockReason);
	},
});

export const mockMember = defineRule({
	query: ast("JS_COMPUTED_MEMBER_EXPRESSION", "JS_STATIC_MEMBER_EXPRESSION"),
	run(node) {
		if (readMember(node) !== "mock") return;
		refuse(node, mockReason);
	},
});

export const mockBinding = defineRule({
	query: ast(
		"JS_OBJECT_BINDING_PATTERN_PROPERTY",
		"JS_OBJECT_BINDING_PATTERN_SHORTHAND_PROPERTY",
	),
	run(node) {
		if (readKey(node) !== "mock") return;
		refuse(node, mockReason);
	},
});

const findReason = (file: string, name: string | undefined) => {
	if (name === undefined) {
		return "write the name of the module as a plain string.";
	}
	return isPath(name) && isLeaving({ file, name, folder: "e2e" })
		? `${name} leaves e2e/. An E2E test runs the program and does not import it.`
		: undefined;
};

export const leavingImport = defineRule({
	query: referenceQuery,
	run(node, context) {
		const start = context.filePath.lastIndexOf("/e2e/") + 1;
		const file = context.filePath.slice(start);
		const reference = readReference(node);
		if (reference === undefined || !file.startsWith("e2e/")) return;
		const reason = findReason(file, reference.name);
		if (reason === undefined) return;
		refuse(node, reason);
	},
});
