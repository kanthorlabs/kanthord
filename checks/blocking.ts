import {
	type AnyJsAstNode,
	ast,
	defineRule,
	type JsAstNode,
	registerDiagnostic,
} from "@biomejs/runtime/plugin";
import {
	readMember,
	readPlain,
	readReference,
	referenceQuery,
	stripPrefix,
	unwrap,
} from "./module-reference.ts";

const passingModuleList = ["child_process", "crypto", "fs", "sqlite", "zlib"];

const wholeClauseList = [
	"JS_IMPORT_COMBINED_CLAUSE",
	"JS_IMPORT_DEFAULT_CLAUSE",
	"JS_IMPORT_NAMESPACE_CLAUSE",
];

const waitOwnerList = ["Atomics", "globalThis.Atomics"];

const unprefixedList = [
	"_http_agent",
	"_http_client",
	"_http_common",
	"_http_incoming",
	"_http_outgoing",
	"_http_server",
	"_tls_common",
	"_tls_wrap",
	"assert",
	"assert/strict",
	"async_hooks",
	"buffer",
	"child_process",
	"cluster",
	"console",
	"constants",
	"crypto",
	"dgram",
	"diagnostics_channel",
	"dns",
	"dns/promises",
	"domain",
	"events",
	"ffi",
	"fs",
	"fs/promises",
	"http",
	"http2",
	"https",
	"inspector",
	"inspector/promises",
	"module",
	"net",
	"os",
	"path",
	"path/posix",
	"path/win32",
	"perf_hooks",
	"process",
	"punycode",
	"querystring",
	"readline",
	"readline/promises",
	"repl",
	"sea",
	"sqlite",
	"stream",
	"stream/consumers",
	"stream/promises",
	"stream/web",
	"string_decoder",
	"sys",
	"test",
	"test/reporters",
	"timers",
	"timers/promises",
	"tls",
	"trace_events",
	"tty",
	"url",
	"util",
	"util/types",
	"v8",
	"vm",
	"wasi",
	"worker_threads",
	"zlib",
];

const isNodeModule = (name: string) =>
	name.startsWith("node:") || unprefixedList.includes(name);

const isPassing = (name: string) =>
	passingModuleList.includes(stripPrefix(name));

const refuse = (node: JsAstNode, reason: string) => {
	registerDiagnostic(node, "error", `blocking: ${reason}`);
};

export const blockingModule = defineRule({
	query: referenceQuery,
	run(node) {
		const reference = readReference(node);
		const name = reference?.name;
		if (name === undefined || !isPassing(name)) return;
		const isNamed =
			reference?.form === "static" &&
			!wholeClauseList.includes(node.parent?.kind ?? "");
		if (isNamed) return;
		refuse(
			node,
			`import each asynchronous function of ${name} by its name. A blocking call can pass through the whole module.`,
		);
	},
});

const readImported = (specifier: AnyJsAstNode) => {
	switch (specifier.kind) {
		case "JS_SHORTHAND_NAMED_IMPORT_SPECIFIER":
			return specifier.localName?.text;
		case "JS_NAMED_IMPORT_SPECIFIER":
			return specifier.name?.text;
		case "JS_EXPORT_NAMED_FROM_SPECIFIER":
			return specifier.sourceName?.text;
		default:
			return undefined;
	}
};

const readSource = (specifier: JsAstNode) => {
	const clause = specifier
		.ancestors()
		.find((ancestor) => "source" in ancestor && ancestor.source !== undefined);
	const source = clause && "source" in clause ? clause.source : undefined;
	return source?.kind === "JS_MODULE_SOURCE"
		? readPlain(source.valueToken)
		: undefined;
};

export const blockingName = defineRule({
	query: ast(
		"JS_EXPORT_NAMED_FROM_SPECIFIER",
		"JS_NAMED_IMPORT_SPECIFIER",
		"JS_SHORTHAND_NAMED_IMPORT_SPECIFIER",
	),
	run(node) {
		const source = readSource(node);
		const imported = readImported(node);
		const name = readPlain(imported) ?? imported;
		if (source === undefined || name === undefined) return;
		const isSync = name.endsWith("Sync") && isNodeModule(source);
		const isDefault =
			name === "default" &&
			node.kind !== "JS_EXPORT_NAMED_FROM_SPECIFIER" &&
			isPassing(source);
		if (!isSync && !isDefault) return;
		refuse(
			node,
			`${name} of ${source} blocks, or lets a blocking call through. Import the asynchronous function.`,
		);
	},
});

const isWaitOwner = (node: AnyJsAstNode | undefined) =>
	waitOwnerList.includes(unwrap(node)?.text ?? "");

const waitReason =
	"Atomics.wait stops the program. Use Atomics.waitAsync instead.";

export const blockingWait = defineRule({
	query: ast("JS_COMPUTED_MEMBER_EXPRESSION", "JS_STATIC_MEMBER_EXPRESSION"),
	run(node) {
		if (readMember(node) !== "wait" || !isWaitOwner(node.object)) return;
		refuse(node, waitReason);
	},
});

const readKey = (property: AnyJsAstNode) => {
	if (property.kind === "JS_OBJECT_BINDING_PATTERN_SHORTHAND_PROPERTY") {
		return property.identifier?.text;
	}
	return property.kind === "JS_OBJECT_BINDING_PATTERN_PROPERTY"
		? property.member?.text
		: undefined;
};

export const blockingWaitBinding = defineRule({
	query: ast("JS_VARIABLE_DECLARATOR"),
	run(node) {
		if (!isWaitOwner(node.initializer?.expression)) return;
		if (node.id?.kind !== "JS_OBJECT_BINDING_PATTERN") return;
		if (!node.id.properties.some((property) => readKey(property) === "wait"))
			return;
		refuse(node, waitReason);
	},
});
