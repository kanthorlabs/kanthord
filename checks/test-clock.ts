import {
	type AnyJsAstNode,
	ast,
	defineRule,
	type JsAstNode,
	registerDiagnostic,
} from "@biomejs/runtime/plugin";
import { isOwner, readKey } from "./member.ts";
import {
	readImported,
	readMember,
	readPlain,
	readReference,
	readSource,
	referenceQuery,
	stripPrefix,
	unwrap,
} from "./module-reference.ts";
import { findDeclaration, wrapperKindSet } from "./syntax.ts";
import { listTestCall } from "./test-call.ts";
import { isOutsideType } from "./written-name.ts";

const timerList = ["setInterval", "setTimeout"];

const timerModuleList = ["timers", "timers/promises"];

const processModule = "child_process";

const programCallList = [
	"exec",
	"execFile",
	"execFileSync",
	"execSync",
	"fork",
	"spawn",
	"spawnSync",
];

const ownerListByMember = new Map([
	["timeout", ["AbortSignal", "globalThis.AbortSignal"]],
	["wait", ["Atomics", "globalThis.Atomics"]],
]);

const sleepCommand =
	// allow-regex: finds sleep where a shell starts a command, or before a duration
	/(?:^["']?|[\n;&|(`{])\s*(?:[\w./-]*\/)?sleep(?![\w.-])|(?<![\w-])sleep\s+(?:\.?\d|\$|infinity)/;

// allow-regex: finds an escape that starts a new word in the source of a string
const spaceEscape = /\\[nrt]/g;

const refuse = (node: JsAstNode, reason: string) => {
	registerDiagnostic(node, "error", `test-clock: ${reason}`);
};

const refuseWait = (node: JsAstNode, name: string) => {
	refuse(node, `do not use ${name}. A test waits for an event, not for time.`);
};

export const timerName = defineRule({
	query: ast("JS_REFERENCE_IDENTIFIER"),
	run(node) {
		const name = node.valueToken ?? "";
		if (!timerList.includes(name)) return;
		refuseWait(node, name);
	},
});

export const timerMember = defineRule({
	query: ast("JS_COMPUTED_MEMBER_EXPRESSION", "JS_STATIC_MEMBER_EXPRESSION"),
	run(node) {
		const member = readMember(node) ?? "";
		const ownerList = ownerListByMember.get(member) ?? [];
		if (!timerList.includes(member) && !isOwner(node.object, ownerList)) return;
		refuseWait(node, member);
	},
});

export const timerBinding = defineRule({
	query: ast(
		"JS_OBJECT_BINDING_PATTERN_PROPERTY",
		"JS_OBJECT_BINDING_PATTERN_SHORTHAND_PROPERTY",
	),
	run(node) {
		const key = readKey(node) ?? "";
		const declarator = node.parent?.parent?.parent;
		const owner =
			declarator?.kind === "JS_VARIABLE_DECLARATOR"
				? declarator.initializer?.expression
				: undefined;
		const ownerList = ownerListByMember.get(key) ?? [];
		if (!timerList.includes(key) && !isOwner(owner, ownerList)) return;
		refuseWait(node, key);
	},
});

export const timerModule = defineRule({
	query: referenceQuery,
	run(node) {
		const name = readReference(node)?.name;
		if (name === undefined || !timerModuleList.includes(stripPrefix(name)))
			return;
		refuseWait(node, name);
	},
});

export const sleepText = defineRule({
	query: ast("JS_STRING_LITERAL_EXPRESSION", "JS_TEMPLATE_CHUNK_ELEMENT"),
	run(node) {
		const text =
			node.kind === "JS_STRING_LITERAL_EXPRESSION"
				? node.valueToken
				: node.templateChunkToken;
		if (!sleepCommand.test(text?.replaceAll(spaceEscape, "\n") ?? "")) return;
		refuseWait(node, "a sleep command");
	},
});

const isTimeout = (member: AnyJsAstNode | undefined) => {
	if (member?.kind === "JS_SHORTHAND_PROPERTY_OBJECT_MEMBER") {
		return member.name?.text === "timeout";
	}
	if (member?.kind !== "JS_PROPERTY_OBJECT_MEMBER") return false;
	if (member.name?.kind !== "JS_LITERAL_MEMBER_NAME") return false;
	const name = member.name.value;
	return (readPlain(name) ?? name) === "timeout";
};

export const testTimeout = defineRule({
	query: ast("JS_MODULE", { semantic: true }),
	run(root, context) {
		listTestCall(root, context.model)
			.flatMap((call) => call.arguments?.args ?? [])
			.flatMap((argument) =>
				argument?.kind === "JS_OBJECT_EXPRESSION" ? argument.members : [],
			)
			.filter(isTimeout)
			.forEach((member) => {
				if (member === undefined) return;
				refuse(
					member,
					"do not give a test its own timeout. All tests share the limit of the test script.",
				);
			});
	},
});

const namedImportReason = `import from node:${processModule} only by name, as in import { spawn }. In another form, a call without a limit cannot be seen.`;

export const processReference = defineRule({
	query: referenceQuery,
	run(node) {
		const reference = readReference(node);
		if (stripPrefix(reference?.name ?? "") !== processModule) return;
		const isNamed =
			reference?.form === "static" &&
			node.parent?.kind === "JS_IMPORT_NAMED_CLAUSE";
		if (isNamed) return;
		refuse(node, namedImportReason);
	},
});

const readProcessImport = (specifier: AnyJsAstNode | undefined) => {
	if (
		specifier?.kind !== "JS_NAMED_IMPORT_SPECIFIER" &&
		specifier?.kind !== "JS_SHORTHAND_NAMED_IMPORT_SPECIFIER"
	) {
		return undefined;
	}
	if (stripPrefix(readSource(specifier) ?? "") !== processModule)
		return undefined;
	const imported = readImported(specifier) ?? "";
	return readPlain(imported) ?? imported;
};

export const processDefault = defineRule({
	query: ast("JS_NAMED_IMPORT_SPECIFIER"),
	run(node) {
		if (readProcessImport(node) !== "default") return;
		refuse(node, namedImportReason);
	},
});

const isLimited = (argument: AnyJsAstNode | undefined) => {
	const written = unwrap(argument);
	return (
		written?.kind === "JS_OBJECT_EXPRESSION" && written.members.some(isTimeout)
	);
};

const findCallReason = (name: string, expression: AnyJsAstNode | undefined) => {
	const call = expression
		?.ancestors()
		.find((ancestor) => !wrapperKindSet.has(ancestor));
	if (call?.kind !== "JS_CALL_EXPRESSION") {
		return `use ${name} only as the function of a call. In another place, a call without a limit cannot be seen.`;
	}
	return call.arguments?.args.some(isLimited)
		? undefined
		: `give ${name} a timeout in an object of the call, such as { timeout: childLimit }. Without it, a program that never ends keeps the test run from ending.`;
};

export const unlimitedCall = defineRule({
	query: ast("JS_REFERENCE_IDENTIFIER", { semantic: true }),
	run(node, context) {
		const declaration = findDeclaration(node, context.model);
		const name = readProcessImport(declaration?.parent) ?? "";
		if (!programCallList.includes(name) || !isOutsideType(node)) return;
		const reason = findCallReason(name, node.parent);
		if (reason === undefined) return;
		refuse(node, reason);
	},
});
