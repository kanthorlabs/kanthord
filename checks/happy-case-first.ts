import {
	type AnyJsAstNode,
	ast,
	defineRule,
	type JsCallExpression,
	nodeKinds,
	registerDiagnostic,
} from "@biomejs/runtime/plugin";
import { isTestFile } from "./regex-marker.ts";
import {
	defaultName,
	namespaceName,
	type RunnerImport,
	runnerImportListOf,
	textOf,
} from "./runner.ts";

type Role = "test" | "suite";

interface Suite {
	testCount: number;
}

const happyPrefix = "happy case: ";
const edgePrefix = "edge case: ";
const titleMessage = `A test title is a string that starts with \`${happyPrefix}\` or \`${edgePrefix}\`, and a description follows.`;
const firstTestMessage = `The first test of a suite is its happy case. Start its title with \`${happyPrefix}\`.`;
const oneHappyCaseMessage = `A suite has one happy case, and it is the first test. Move this case into the first test, or start its title with \`${edgePrefix}\`.`;
const placeMessage =
	"A test is declared at the top level of a file or of a `describe`. Put the loop over the cases inside one test.";

const roleByName = new Map<string, Role>([
	[defaultName, "test"],
	["test", "test"],
	["it", "test"],
	["describe", "suite"],
	["suite", "suite"],
]);
const variantNameSet = new Set(["skip", "only", "todo"]);
const callKindSet = nodeKinds("JS_CALL_EXPRESSION");

const localNameOf = (node: AnyJsAstNode | undefined): string =>
	node?.kind === "JS_IDENTIFIER_EXPRESSION" ? textOf(node.name) : "";

const importOf = (
	node: AnyJsAstNode | undefined,
	importList: RunnerImport[],
): RunnerImport | undefined =>
	importList.find(
		(runnerImport) => runnerImport.localName === localNameOf(node),
	);

const roleOf = (
	callee: AnyJsAstNode | undefined,
	importList: RunnerImport[],
): Role | undefined => {
	if (callee?.kind === "JS_IDENTIFIER_EXPRESSION") {
		return roleByName.get(importOf(callee, importList)?.name ?? "");
	}
	if (callee?.kind !== "JS_STATIC_MEMBER_EXPRESSION") {
		return undefined;
	}
	const memberName = textOf(callee.member);
	if (importOf(callee.object, importList)?.name === namespaceName) {
		return roleByName.get(memberName);
	}
	const objectRole = roleOf(callee.object, importList);
	if (variantNameSet.has(memberName)) {
		return objectRole;
	}
	return objectRole === "test" ? roleByName.get(memberName) : undefined;
};

const callbackOf = (holder: AnyJsAstNode): AnyJsAstNode | undefined => {
	const parent = holder.parent;
	if (parent?.kind === "JS_ARROW_FUNCTION_EXPRESSION") {
		return parent;
	}
	const body = parent?.parent?.parent;
	return parent?.kind === "JS_EXPRESSION_STATEMENT" &&
		body?.kind === "JS_FUNCTION_BODY"
		? body.parent
		: undefined;
};

const isInFileOrSuite = (
	call: JsCallExpression,
	importList: RunnerImport[],
): boolean => {
	const holder =
		call.parent?.kind === "JS_AWAIT_EXPRESSION" ? call.parent : call;
	const statement = holder.parent;
	if (
		statement?.kind === "JS_EXPRESSION_STATEMENT" &&
		statement.parent?.kind === "JS_MODULE_ITEM_LIST"
	) {
		return true;
	}
	const callback = callbackOf(holder);
	const owner = callback?.parent?.parent?.parent;
	return (
		(callback?.kind === "JS_ARROW_FUNCTION_EXPRESSION" ||
			callback?.kind === "JS_FUNCTION_EXPRESSION") &&
		callback.parent?.kind === "JS_CALL_ARGUMENT_LIST" &&
		owner?.kind === "JS_CALL_EXPRESSION" &&
		roleOf(owner.callee, importList) === "suite"
	);
};

const hasPrefix = (title: string, prefix: string): boolean =>
	title.startsWith(prefix) && title.slice(prefix.length).trim() !== "";

const titleMessageOf = (
	title: string,
	isFirst: boolean,
): string | undefined => {
	const isHappy = hasPrefix(title, happyPrefix);
	if (!(isHappy || hasPrefix(title, edgePrefix))) {
		return titleMessage;
	}
	if (isFirst && !isHappy) {
		return firstTestMessage;
	}
	return !isFirst && isHappy ? oneHappyCaseMessage : undefined;
};

const checkTitle = (call: JsCallExpression, suite: Suite): void => {
	const first = call.arguments?.args[0];
	const title =
		first?.kind === "JS_STRING_LITERAL_EXPRESSION"
			? textOf(first).slice(1, -1)
			: "";
	const message = titleMessageOf(title, suite.testCount === 0);
	suite.testCount += 1;
	if (message !== undefined) {
		registerDiagnostic(first ?? call, "error", message);
	}
};

export const happyCaseFirst = defineRule({
	query: ast("JS_MODULE", "JS_SCRIPT"),
	run(root, context) {
		if (!isTestFile(context.filePath)) {
			return;
		}
		const importList = runnerImportListOf(root);
		const suiteList: Suite[] = [{ testCount: 0 }];
		root.walk(
			callKindSet,
			(call) => {
				const role = roleOf(call.callee, importList);
				const suite = suiteList.at(-1);
				if (role === undefined || suite === undefined) {
					return;
				}
				const isPlaced = isInFileOrSuite(call, importList);
				if (!isPlaced) {
					registerDiagnostic(call.callee ?? call, "error", placeMessage);
				}
				if (role === "suite") {
					suiteList.push({ testCount: 0 });
				}
				if (role === "test" && isPlaced) {
					checkTitle(call, suite);
				}
			},
			(call) => {
				if (roleOf(call.callee, importList) === "suite") {
					suiteList.pop();
				}
			},
		);
	},
});
