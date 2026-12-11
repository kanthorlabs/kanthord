import {
	type AnyJsAstNode,
	ast,
	defineRule,
	registerDiagnostic,
} from "@biomejs/runtime/plugin";
import { textOf } from "./runner.ts";

const agentPackage = "@kanthord/agent";
const agentDirectory = "agent";
const workerPath = ["client", "src", "worker"];
const importMessage =
	"A worker imports nothing from `agent/` or `@kanthord/agent`. Import the interfaces from `@kanthord/contracts`, and let the factory of `client/src/platform.ts` create the platform.";

const partListOf = (path: string): string[] =>
	path.replaceAll("\\", "/").split("/");

const rootLengthOf = (partList: string[]): number => {
	let length = -1;
	for (const [position] of partList.entries()) {
		const isWorker = workerPath.every(
			(part, offset) => partList[position + offset] === part,
		);
		if (isWorker) {
			length = position;
		}
	}
	return length;
};

const resolvedOf = (specifier: string, filePath: string): string[] => {
	const partList = partListOf(filePath).slice(0, -1);
	for (const part of partListOf(specifier)) {
		if (part === "..") {
			partList.pop();
		}
		if (part !== ".." && part !== "." && part !== "") {
			partList.push(part);
		}
	}
	return partList;
};

const isAgentPath = (specifier: string, filePath: string): boolean => {
	const rootLength = rootLengthOf(partListOf(filePath));
	const resolved = resolvedOf(specifier, filePath);
	const rootList = partListOf(filePath).slice(0, rootLength);
	return (
		rootLength >= 0 &&
		rootList.every((part, position) => resolved[position] === part) &&
		resolved[rootLength] === agentDirectory
	);
};

const isRefused = (specifier: string, filePath: string): boolean =>
	specifier === agentPackage ||
	specifier.startsWith(`${agentPackage}/`) ||
	(specifier.startsWith(".") && isAgentPath(specifier, filePath));

const isQuoted = (node: AnyJsAstNode | undefined): boolean =>
	node?.kind === "JS_STRING_LITERAL_EXPRESSION" ||
	node?.kind === "JS_MODULE_SOURCE";

export const workerImport = defineRule({
	query: ast("JS_MODULE_SOURCE", "JS_IMPORT_CALL_EXPRESSION"),
	run(node, context) {
		const source =
			node.kind === "JS_MODULE_SOURCE" ? node : node.arguments?.args[0];
		const isRejected =
			source === undefined ||
			!isQuoted(source) ||
			isRefused(textOf(source).slice(1, -1), context.filePath);
		if (isRejected) {
			registerDiagnostic(source ?? node, "error", importMessage);
		}
	},
});
