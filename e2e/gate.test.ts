import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import {
	cpSync,
	type DisposableTempDir,
	existsSync,
	mkdirSync,
	mkdtempDisposableSync,
	readFileSync,
	realpathSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { describe, test } from "node:test";

type FileByPath = Record<string, string>;

interface Run {
	status: number | null;
	output: string;
}

interface RunParams {
	directory: string;
	command: string;
	argumentList: string[];
}

interface Refusal {
	path: string;
	source: string;
	reason: string;
}

interface Entry {
	path: string;
	kind: string;
	reason: string;
}

interface Attempt {
	branch: string;
	message: string;
	fileByPath: FileByPath;
	unstagedFileByPath?: FileByPath;
	reason: RegExp;
}

type CommitAttempt = Omit<Attempt, "reason">;

const repository = resolve(import.meta.dirname, "..");
const gateFileList = [
	"package.json",
	"biome.json",
	"tsconfig.json",
	"checks",
	".husky/pre-commit",
	".husky/pre-push",
	".husky/commit-msg",
];
const listPath = "checks/e2e-first.json";
const suppression = ["biome", "ignore"].join("-");
const commentReason = "A code comment is forbidden";
const regexReason = "A regular expression is forbidden";
const markerReason =
	"The marker comment has no regular expression in its statement";
const countReason = "A parameter list holds at most three parameters";
const paramsTypeReason =
	"The parameter `params` has a named type that ends with `Params`";
const inlineTypeReason = "An inline object type is forbidden";
const titleReason =
	"A test title is a string that starts with `happy case: ` or `edge case: `";
const firstTestReason = "The first test of a suite is its happy case";
const oneHappyCaseReason = "A suite has one happy case";
const placeReason =
	"A test is declared at the top level of a file or of a `describe`";
const importReason = "An E2E test imports nothing from outside `e2e/`";
const mockReason = "An E2E test does not use `mock` of `node:test`";
const workerReason =
	"A worker imports nothing from `agent/` or `@kanthord/agent`";
const syncReason =
	"A method that blocks the main thread is forbidden in a program";
const wholeReason =
	"A program imports `node:fs` and `node:child_process` by name, never whole";
const inputReason = "does not verify this parameter";
const reExportReason =
	"A program never re-exports from `node:fs` or `node:child_process`";
const elseReason = "An `else` is forbidden";
const nestedBranchReason = "A branch sits inside no other branch";
const functionFieldReason = "A field of a `*Params` type is never a function";
const functionParameterReason = "A parameter is never a function";
const functionSchemaReason =
	"A field of a `*Params` schema never accepts a function";
const nestedFunctionReason =
	"A function is declared at the top level of a file";
const nestedTernaryReason = "noNestedTernary";
const subjectReason = /does not follow "<type>\(<scope>\): <subject>"/;
const branchReason = /does not follow "<type>\/#<issueNumber>-<alias>"/;
const usageReason = /Usage: node --run worktree -- /;
const addReason = /The worktree is not made: git cannot add /;
const installReason =
	/The worktree is removed: pnpm install did not install it with its git hooks/;
const installFileList = [
	"pnpm-lock.yaml",
	"pnpm-workspace.yaml",
	"agent/package.json",
	"client/package.json",
	"contracts/package.json",
];
const worktreeBranch = "feat/#7-sample";

const lineListOf = (...lineList: string[]): string =>
	[...lineList, ""].join("\n");

const assertImport = 'import assert from "node:assert/strict";';
const testImport = 'import { test } from "node:test";';
const zodImport = 'import { z } from "zod";';
const happyTitle = '"happy case: one is one"';
const edgeTitle = '"edge case: one is not two"';

const caseOf = (call: string, title: string): string[] => [
	`${call}(${title}, () => {`,
	"\tassert.equal(1, 1);",
	"});",
];

const indent = (lineList: string[]): string[] =>
	lineList.map((line) => `\t${line}`);

const testSourceOf = (...lineList: string[]): string =>
	lineListOf(assertImport, testImport, "", ...lineList);

const answerTestOf = (...importList: string[]): string =>
	lineListOf(
		assertImport,
		testImport,
		...importList,
		"",
		'test("happy case: the answer is 42", () => {',
		"\tassert.equal(answer, 42);",
		"});",
	);

const listOf = (entryList: Entry[]): string =>
	`${JSON.stringify(entryList, null, "\t")}\n`;

const cleanSource = "export const answer = 42;\n";
const passingTest = testSourceOf(...caseOf("test", happyTitle));
const failingTest = testSourceOf(
	'test("happy case: one is two", () => {',
	"\tassert.equal(1, 2);",
	"});",
);
const pushReason = /The gate fails on refs\/heads\/feat\/#1-init at /;
const docTest = testSourceOf(
	...caseOf("test", '"happy case: the documents hold"'),
);
const codeTest = testSourceOf(
	'test("happy case: the code holds", () => {',
	"\tassert.equal(1, 2);",
	"});",
);
const gateRun = "Running the gate on";
const sumParams = "export interface SumParams {\n\textra: number;\n}\n";
const marker = "// allow-regex: the standard defines this pattern";
const hasDigit =
	"export const hasDigit = (text: string): boolean => /[0-9]/.test(text);";

const digitOf = (construction: string): string =>
	`export const digit = ${construction};\n`;

const dynamicOf = (specifier: string, ...lineList: string[]): string =>
	testSourceOf(
		...lineList,
		'test("happy case: the answer is 42", async () => {',
		`\tconst { answer } = await import(${specifier});`,
		"\tassert.equal(answer, 42);",
		"});",
	);

const readOf = (source: string): string =>
	`\tconst read = ${source}.fn(() => 42);`;

const mockTestOf = (name: string, read: string | string[]): string =>
	lineListOf(
		assertImport,
		`import { ${name} } from "node:test";`,
		"",
		'test("happy case: the answer is 42", (context) => {',
		...(typeof read === "string" ? [readOf(read)] : read),
		"\tassert.equal(read(), 42, context.name);",
		"});",
	);

const importOf = (clause: string): string[] => [
	assertImport,
	`import ${clause} from "node:test";`,
	"",
];

const valueListFunctionOf = (...lineList: string[]): string =>
	lineListOf(
		"export const run = (valueList: number[]): void => {",
		...indent(lineList),
		"};",
	);

const valueFunctionOf = (...lineList: string[]): string =>
	lineListOf(
		"export const run = (value: number): number => {",
		...indent(lineList),
		"};",
	);

const boxFunctionOf = (...lineList: string[]): string =>
	lineListOf(
		"export const boxOf = (width: number): object => {",
		"\tclass Box {",
		...indent(indent(lineList)),
		"\t}",
		"\treturn new Box();",
		"};",
	);

const logIfSeveral = [
	"if (valueList.length > 1) {",
	"\tconsole.log(valueList);",
	"}",
];
const proxyHandler = [
	"\tset(target, params, value, receiver): boolean {",
	"\t\treturn Reflect.set(target, params, value, receiver);",
	"\t},",
];

const nameSchema = "const Name = z.string().trim().min(1);";
const untrusted = "export const echo = (text: string): string => text;\n";

const verifiedOf = (parse: string): string =>
	lineListOf(
		zodImport,
		"",
		nameSchema,
		`export const echo = (text: string): string => ${parse};`,
	);

const environment = Object.fromEntries(
	Object.entries(process.env).filter(
		([key]) =>
			key !== "NODE_TEST_CONTEXT" &&
			!key.startsWith("GIT_") &&
			!key.startsWith("pnpm_"),
	),
);

const run = (params: RunParams): Promise<Run> =>
	new Promise((settle) => {
		execFile(
			params.command,
			params.argumentList,
			{ cwd: params.directory, encoding: "utf8", env: environment },
			(error, stdout, stderr) => {
				const code = error === null ? 0 : error.code;
				settle({
					status: typeof code === "number" ? code : null,
					output: `${stdout}${stderr}`,
				});
			},
		);
	});

const writeFileByPath = (directory: string, fileByPath: FileByPath): void => {
	for (const [path, content] of Object.entries(fileByPath)) {
		mkdirSync(dirname(join(directory, path)), { recursive: true });
		writeFileSync(join(directory, path), content);
	}
};

const copyGate = (directory: string): void => {
	for (const file of gateFileList) {
		cpSync(join(repository, file), join(directory, file), {
			recursive: true,
		});
	}
};

const projectDirectory = (): DisposableTempDir =>
	mkdtempDisposableSync(join(tmpdir(), "kanthord-gate-"));

const writeProject = (directory: string, fileByPath: FileByPath): void => {
	copyGate(directory);
	symlinkSync(
		join(repository, "node_modules"),
		join(directory, "node_modules"),
	);
	writeFileByPath(directory, {
		"src/answer.ts": cleanSource,
		"e2e/answer.test.ts": passingTest,
		[listPath]: listOf([]),
		...fileByPath,
	});
};

const gate = async (fileByPath: FileByPath): Promise<Run> => {
	using project = projectDirectory();
	writeProject(project.path, fileByPath);
	return await run({
		directory: project.path,
		command: "node",
		argumentList: ["--run", "check"],
	});
};

const git = (directory: string, argumentList: string[]): Promise<Run> =>
	run({ directory, command: "git", argumentList });

const writeRepository = async (directory: string): Promise<void> => {
	writeProject(directory, { ".gitignore": "node_modules\n" });
	accept(await git(directory, ["init", "--quiet"]));
	accept(await git(directory, ["config", "user.name", "gate"]));
	accept(await git(directory, ["config", "user.email", "gate@kanthord.test"]));
	accept(
		await run({
			directory,
			command: "node",
			argumentList: ["--run", "prepare"],
		}),
	);
};

const commitIn = async (
	directory: string,
	attempt: CommitAttempt,
): Promise<Run> => {
	writeFileByPath(directory, attempt.fileByPath);
	const head = `refs/heads/${attempt.branch}`;
	await git(directory, ["symbolic-ref", "HEAD", head]);
	await git(directory, ["add", "--all"]);
	writeFileByPath(directory, attempt.unstagedFileByPath ?? {});
	return git(directory, ["commit", "--message", attempt.message]);
};

const remoteDirectory = (): DisposableTempDir =>
	mkdtempDisposableSync(join(tmpdir(), "kanthord-remote-"));

const addRemote = async (directory: string, remote: string): Promise<void> => {
	accept(await git(remote, ["init", "--quiet", "--bare"]));
	accept(await git(directory, ["remote", "add", "origin", remote]));
};

const push = (directory: string, argumentList: string[]): Promise<Run> =>
	git(directory, ["push", "--quiet", "origin", ...argumentList]);

const gateRunCountOf = (output: string): number =>
	output.split(gateRun).length - 1;

const blockListOf = (output: string): string[] =>
	output
		.split(/\n(?=.*━━━$)/m)
		.flatMap((block) => (block.includes("━━━") ? [block] : block.split("\n")));

const isReported = (output: string, refusal: Refusal): boolean =>
	blockListOf(output).some(
		(block) =>
			(block.startsWith(`${refusal.path}:`) ||
				block.startsWith(`${refusal.path} `)) &&
			block.includes(refusal.reason),
	);

const refuse = (result: Run, reason: RegExp): void => {
	assert.notEqual(result.status, 0, result.output);
	assert.match(result.output, reason);
};

const accept = (result: Run): void => {
	assert.equal(result.status, 0, result.output);
};

const refusalListOf = (reason: string, sourceByPath: FileByPath): Refusal[] =>
	Object.entries(sourceByPath).map(([path, source]) => ({
		path,
		source,
		reason,
	}));

const refuseEach = async (
	refusalList: Refusal[],
	fileByPath: FileByPath = {},
): Promise<Run> => {
	const result = await gate({
		...fileByPath,
		...Object.fromEntries(
			refusalList.map((refusal) => [refusal.path, refusal.source]),
		),
	});
	assert.notEqual(result.status, 0, result.output);
	assert.doesNotMatch(result.output, /Diagnostics not shown/);
	assert.deepEqual(
		refusalList.filter((refusal) => !isReported(result.output, refusal)),
		[],
		result.output,
	);
	return result;
};

describe("gate", { concurrency: true }, () => {
	test("happy case: accepts a clean project and runs its tests", async () => {
		const result = await gate({});
		accept(result);
		assert.match(result.output, /pass 1/);
	});

	test("edge case: refuses a badly formatted file and a lint error", async () => {
		await refuseEach([
			{
				path: "src/format.ts",
				source: "export const extra   =   1\n",
				reason: "Formatter would have printed",
			},
			{
				path: "src/lint.ts",
				source: "export const extra = (): void => {\n\tdebugger;\n};\n",
				reason: "noDebugger",
			},
		]);
	});

	test("edge case: refuses a type error and a failing test", async () => {
		const [mistyped, failing] = await Promise.all([
			gate({ "src/extra.ts": 'export const extra: number = "one";\n' }),
			gate({ "e2e/extra.test.ts": failingTest }),
		]);
		refuse(mistyped, /error TS2322/);
		refuse(failing, /fail 1/);
	});
});

describe("comment", { concurrency: true }, () => {
	test("happy case: accepts comment-like text that is not a comment", async () => {
		accept(
			await gate({
				"src/extra.ts": lineListOf(
					"#!/usr/bin/env node",
					'export const line = "// text";',
					"export const block = `/* text */ $".concat("{line}`;"),
					"// allow-regex: the case needs a pattern that looks like a comment",
					"export const pattern = /\\/\\/text/;",
				),
			}),
		);
	});

	test("edge case: refuses each kind of comment", async () => {
		const mistyped = 'export const extra: number = "one";\n';
		await refuseEach(
			refusalListOf(commentReason, {
				"src/line.ts": "// note\nexport const extra = 1;\n",
				"src/block.ts": "export const extra = 1; /* note */\n",
				"src/doc.ts": "/** note */\nexport const extra = 1;\n",
				"src/end.ts": "export const extra = 1;\n// note\n",
				"src/expect-error.ts": `// @ts-expect-error\n${mistyped}`,
				"src/ignore.ts": `// @ts-ignore\n${mistyped}`,
				"src/nocheck.ts": `// @ts-nocheck\n${mistyped}`,
			}),
		);
	});

	test("edge case: refuses a linter suppression comment", async () => {
		await refuseEach([
			{
				path: "src/extra.ts",
				source: `// ${suppression} lint/plugin: silence\n// note\nexport const extra = 1;\n`,
				reason: "a suppression comment is forbidden",
			},
		]);
	});
});

describe("singular name", { concurrency: true }, () => {
	test("happy case: accepts singular names", async () => {
		accept(
			await gate({
				"src/extra.ts": lineListOf(
					zodImport,
					"",
					"export const Task = z.strictObject({",
					"\tstatus: z.int(),",
					"\tduration_ms: z.int(),",
					"});",
					"export const isReady = true;",
					"export const hasAccess = false;",
					"export const glass = 1;",
					"export const bonus = 2;",
					"export const analysis = 3;",
					"export const series = 4;",
				),
			}),
		);
	});

	test("edge case: accepts the named exceptions and a plural name that a library owns", async () => {
		accept(
			await gate({
				"src/exception.ts": lineListOf(
					zodImport,
					"",
					"export const Task = z.strictObject({",
					"\tbindings: z.string(),",
					"\texternals: z.string(),",
					"\tmounts: z.string(),",
					"\tvariables: z.string(),",
					"\terrors: z.string(),",
					"});",
					"export const errorsOfMounts = 1;",
				),
				"src/library.ts": lineListOf(
					'import { parseArgs } from "node:util";',
					"",
					"export const argument = parseArgs({",
					'\toptions: { file: { type: "string" } },',
					"});",
				),
			}),
		);
	});

	test("edge case: refuses each plural name", async () => {
		await refuseEach([
			{
				path: "src/variable.ts",
				source: "export const items = [1];\n",
				reason: 'The name "items" holds the plural word "items"',
			},
			{
				path: "src/inside.ts",
				source: "export const filesIn = 1;\n",
				reason: 'The name "filesIn" holds the plural word "files"',
			},
			{
				path: "src/irregular.ts",
				source: "export const children = [1];\n",
				reason: 'The name "children" holds the plural word "children"',
			},
			{
				path: "src/member.ts",
				source: "export interface Task {\n\tlabels: string;\n}\n",
				reason: 'The name "labels" holds the plural word "labels"',
			},
			{
				path: "src/schema.ts",
				source: lineListOf(
					zodImport,
					"",
					"export const Task = z.strictObject({ labels: z.string() });",
				),
				reason: 'The name "labels" holds the plural word "labels"',
			},
			{
				path: "src/wrapped-schema.ts",
				source: lineListOf(
					zodImport,
					"",
					"export const Task = z",
					"\t.strictObject({",
					"\t\tlabels: z.string(),",
					"\t\totherFieldWithAVeryLongNameToForceWrap: z.string(),",
					"\t})",
					"\t.describe(",
					'\t\t"a very long description that forces the chain to break across lines",',
					"\t);",
				),
				reason: 'The name "labels" holds the plural word "labels"',
			},
			{
				path: "src/extended-schema.ts",
				source: lineListOf(
					zodImport,
					"",
					"export const Base = z.strictObject({ name: z.string() });",
					"export const Task = Base.extend({ labels: z.string() });",
				),
				reason: 'The name "labels" holds the plural word "labels"',
			},
			{
				path: "src/private-field.ts",
				source: lineListOf(
					"export class Box {",
					"\t#items: number[] = [];",
					"",
					"\tsize(): number {",
					"\t\treturn this.#items.length;",
					"\t}",
					"}",
				),
				reason: 'The name "#items" holds the plural word "items"',
			},
			{
				path: "src/outside-basic-plane.ts",
				source: 'export interface Task {\n\t"\u{1F600}itemsList": string;\n}\n',
				reason: 'holds the plural word "items"',
			},
		]);
	});
});

describe("parameter list", { concurrency: true }, () => {
	test("happy case: accepts one, two and three parameters that end with params", async () => {
		accept(
			await gate({
				"src/extra.ts": lineListOf(
					sumParams,
					"export const one = (params: SumParams): number => params.extra;",
					"",
					"export const two = (first: number, params: SumParams): number =>",
					"\tfirst + params.extra;",
					"",
					"export const three = (",
					"\tfirst: number,",
					"\tsecond: number,",
					"\tparams: SumParams,",
					"): number => first + second + params.extra;",
				),
			}),
		);
	});

	test("edge case: accepts each function that a library call receives", async () => {
		accept(
			await gate({
				"src/callback.ts": lineListOf(
					"export const total = [1, 2].reduce(",
					"\t(sum, value, index) => sum + value + index,",
					"\t0,",
					");",
				),
				"src/method.ts": lineListOf(
					"export const guarded = new Proxy(",
					"\t{},",
					"\t{",
					...indent(proxyHandler),
					"\t},",
					");",
				),
				"src/arrow-property.ts": lineListOf(
					"export const guarded = new Proxy(",
					"\t{},",
					"\t{",
					"\t\tset: (target, params, value, receiver): boolean =>",
					"\t\t\tReflect.set(target, params, value, receiver),",
					"\t},",
					");",
				),
				"src/array-element.ts": lineListOf(
					"export const handlerList = Array.from([",
					"\t(a: number, b: number, c: number, d: number): number => a + b + c + d,",
					"]);",
				),
				"src/returned-method.ts": lineListOf(
					"export const handlerList = [1].map(() => ({",
					"\tsum(a: number, b: number, c: number, d: number): number {",
					"\t\treturn a + b + c + d;",
					"\t},",
					"}));",
				),
				"src/satisfies.ts": lineListOf(
					"export const guarded = new Proxy({}, {",
					...proxyHandler,
					"} satisfies ProxyHandler<object>);",
				),
				"src/as.ts": lineListOf(
					"export const guarded = new Proxy({}, {",
					...proxyHandler,
					"} as ProxyHandler<object>);",
				),
				"src/conditional.ts": lineListOf(
					"export const guarded = new Proxy(",
					"\t{},",
					"\tMath.random() > 0.5",
					"\t\t? {",
					...indent(indent(indent(proxyHandler))),
					"\t\t\t}",
					"\t\t: {},",
					");",
				),
			}),
		);
	});

	test("edge case: refuses each list that breaks a rule", async () => {
		await refuseEach([
			{
				path: "src/four.ts",
				source:
					"export const sum = (a: number, b: number, c: number, d: number): number =>\n\ta + b + c + d;\n",
				reason: countReason,
			},
			{
				path: "src/third-name.ts",
				source:
					"export const sum = (a: number, b: number, c: number): number =>\n\ta + b + c;\n",
				reason: "The third parameter is named `params`",
			},
			{
				path: "src/params-first.ts",
				source: lineListOf(
					sumParams,
					"export const sum = (params: SumParams, first: number): number =>",
					"\tfirst + params.extra;",
				),
				reason: "The parameter `params` is the last parameter",
			},
			{
				path: "src/params-type.ts",
				source: "export const sum = (params: number): number => params;\n",
				reason: paramsTypeReason,
			},
			{
				path: "src/wrapped-params-type.ts",
				source: lineListOf(
					sumParams,
					"export const sum = (params: Partial<SumParams>): number =>",
					"\tparams.extra ?? 0;",
				),
				reason: paramsTypeReason,
			},
			{
				path: "src/constructor.ts",
				source: lineListOf(
					"export class Box {",
					"\twidth: number;",
					"",
					"\tconstructor(a: number, b: number, c: number, d: number) {",
					"\t\tthis.width = a + b + c + d;",
					"\t}",
					"}",
				),
				reason: countReason,
			},
			{
				path: "src/own-method.ts",
				source: lineListOf(
					"export const handler = {",
					"\tsum(a: number, b: number, c: number, d: number): number {",
					"\t\treturn a + b + c + d;",
					"\t},",
					"};",
				),
				reason: countReason,
			},
			{
				path: "src/function-type.ts",
				source:
					"export type Handler = (a: number, b: number, c: number, d: number) => void;\n",
				reason: countReason,
			},
		]);
	});
});

describe("inline object type", { concurrency: true }, () => {
	test("happy case: accepts an interface with a name", async () => {
		accept(
			await gate({
				"src/extra.ts": lineListOf(
					"export interface Box {",
					"\twidth: number;",
					"}",
					"",
					"export const width = (box: Box): number => box.width;",
				),
			}),
		);
	});

	test("edge case: accepts a mapped type", async () => {
		accept(
			await gate({
				"src/extra.ts":
					'export type Flag = { [Key in "on" | "off"]: boolean };\n',
			}),
		);
	});

	test("edge case: refuses an inline object type of a parameter and of a type alias", async () => {
		await refuseEach([
			{
				path: "src/parameter.ts",
				source:
					"export const width = (box: { width: number }): number => box.width;\n",
				reason: inlineTypeReason,
			},
			{
				path: "src/alias.ts",
				source: "export type Box = { width: number };\n",
				reason: inlineTypeReason,
			},
		]);
	});
});

describe("regular expression", { concurrency: true }, () => {
	test("happy case: accepts a regular expression under the marker comment", async () => {
		accept(await gate({ "src/extra.ts": `${marker}\n${hasDigit}\n` }));
	});

	test("edge case: accepts a regular expression in a test file and a member named RegExp that is not global", async () => {
		accept(
			await gate({
				"src/extra.ts": "export const extra = { RegExp: 1 }.RegExp;\n",
				"e2e/extra.test.ts": testSourceOf(
					'test("happy case: a text holds a digit", () => {',
					'\tassert.match("a1", /[0-9]/);',
					"});",
				),
			}),
		);
	});

	test("edge case: refuses each regular expression without the marker comment", async () => {
		await refuseEach(
			refusalListOf(regexReason, {
				"src/literal.ts": `${hasDigit}\n`,
				"src/next-statement.ts": lineListOf(
					marker,
					hasDigit,
					"export const hasLetter = (text: string): boolean =>",
					"\t/[a-z]/.test(text);",
				),
				"src/new.ts": digitOf('new RegExp("[0-9]")'),
				"src/call.ts": digitOf('RegExp("[0-9]")'),
				"src/global.ts": digitOf('new globalThis.RegExp("[0-9]")'),
				"src/computed.ts": digitOf('new globalThis["RegExp"]("[0-9]")'),
				"src/parenthesized.ts": digitOf('new (RegExp)("[0-9]")'),
				"src/reference.ts": digitOf("RegExp"),
			}),
		);
	});

	test("edge case: refuses each marker comment that is misplaced", async () => {
		await refuseEach([
			{
				path: "src/no-reason.ts",
				source: `// allow-regex:\n${hasDigit}\n`,
				reason: commentReason,
			},
			{
				path: "src/no-regex.ts",
				source: `${marker}\nexport const extra = 1;\n`,
				reason: markerReason,
			},
			{
				path: "src/above-function.ts",
				source: lineListOf(
					marker,
					"export const hasDigit = (text: string): boolean => {",
					"\treturn /[0-9]/.test(text);",
					"};",
				),
				reason: markerReason,
			},
			{
				path: "e2e/extra.test.ts",
				source: testSourceOf(
					'test("happy case: a text holds a digit", () => {',
					`\t${marker}`,
					'\tassert.match("a1", /[0-9]/);',
					"});",
				),
				reason: commentReason,
			},
		]);
	});
});

describe("test below E2E", { concurrency: true }, () => {
	const unitTest = lineListOf(
		assertImport,
		'import { mock, test } from "node:test";',
		'import { answer } from "./answer.ts";',
		"",
		'test("happy case: the answer is 42", () => {',
		"\tconst read = mock.fn(() => answer);",
		"\tassert.equal(read(), 42);",
		"});",
	);
	const reason = "No program shows the answer.";

	test("happy case: accepts a unit test outside e2e that the list holds, and runs it", async () => {
		const result = await gate({
			"src/answer.test.ts": unitTest,
			[listPath]: listOf([
				{ path: "src/answer.test.ts", kind: "unit", reason },
			]),
		});
		accept(result);
		assert.match(result.output, /pass 2/);
	});

	test("edge case: refuses each test file and each entry that breaks a rule", async () => {
		const staleList = listOf([
			{ path: "src/gone.test.ts", kind: "unit", reason },
			{ path: "e2e/answer.test.ts", kind: "integration", reason },
		]);
		const malformedList = listOf([
			{ path: "src/answer.test.ts", kind: "unit", reason: " " },
			{ path: "src/other.test.ts", kind: "e2e", reason },
		]);
		await Promise.all([
			refuseEach([
				{
					path: "src/answer.test.ts",
					source: unitTest,
					reason: 'a test file lives in "e2e/"',
				},
				{
					path: "src/test-helper.ts",
					source: "export const helper = 1;\n",
					reason: "the test runner runs this file",
				},
				{
					path: "test/helper.ts",
					source: "export const helper = 1;\n",
					reason: "the test runner runs this file",
				},
				{
					path: listPath,
					source: staleList,
					reason: '"src/gone.test.ts" is not a test file outside "e2e/"',
				},
				{
					path: listPath,
					source: staleList,
					reason: '"e2e/answer.test.ts" is not a test file outside "e2e/"',
				},
			]),
			refuseEach(
				[
					{ path: listPath, source: malformedList, reason: '"0.reason"' },
					{ path: listPath, source: malformedList, reason: '"1.kind"' },
				],
				{ "src/answer.test.ts": unitTest, "src/other.test.ts": unitTest },
			),
		]);
	});
});

describe("E2E boundary", { concurrency: true }, () => {
	const fake = 'export const answer = "fake";\n';

	test("happy case: accepts an E2E test that imports a fake from inside e2e", async () => {
		const source = lineListOf(
			assertImport,
			testImport,
			'import { answer } from "./fake/platform.ts";',
			"",
			'test("happy case: the platform is a fake", () => {',
			'\tassert.equal(answer, "fake");',
			"});",
		);
		const result = await gate({
			"e2e/fake/platform.ts": fake,
			"e2e/platform.test.ts": source,
			"e2e/deep/platform.test.ts": source.replace("./fake", "../fake"),
		});
		accept(result);
		assert.match(result.output, /pass 3/);
	});

	test("edge case: refuses each import from outside e2e", async () => {
		await refuseEach(
			refusalListOf(importReason, {
				"e2e/parent.test.ts": answerTestOf(
					'import { answer } from "../src/answer.ts";',
				),
				"e2e/deep/grandparent.test.ts": answerTestOf(
					'import { answer } from "../../src/answer.ts";',
				),
				"e2e/deep/detour.test.ts": answerTestOf(
					'import { answer } from "../fake/../../src/answer.ts";',
				),
				"e2e/root.test.ts": answerTestOf(
					'import { answer } from "/src/answer.ts";',
				),
				"e2e/subpath.test.ts": answerTestOf(
					'import { answer } from "#src/answer.ts";',
				),
				"e2e/type.test.ts": lineListOf(
					assertImport,
					testImport,
					'import type { answer } from "../src/answer.ts";',
					"",
					'test("happy case: the answer is 42", () => {',
					"\tconst value: typeof answer = 42;",
					"\tassert.equal(value, 42);",
					"});",
				),
				"e2e/dynamic.test.ts": dynamicOf('"../src/answer.ts"'),
				"e2e/computed.test.ts": dynamicOf(
					"path",
					'const path = ["..", "src", "answer.ts"].join("/");',
					"",
				),
				"e2e/fake/platform.ts":
					'export { answer } from "../../src/answer.ts";\n',
			}),
		);
	});

	test("edge case: refuses each use of mock", async () => {
		await refuseEach(
			refusalListOf(mockReason, {
				"e2e/named.test.ts": mockTestOf("mock, test", "mock"),
				"e2e/alias.test.ts": mockTestOf("mock as spy, test", "spy"),
				"e2e/context.test.ts": mockTestOf("test", "context.mock"),
				"e2e/member.test.ts": mockTestOf("test", "test.mock"),
				"e2e/computed.test.ts": mockTestOf("test", 'context["mock"]'),
				"e2e/destructured.test.ts": mockTestOf("test", [
					"\tconst { mock } = context;",
					readOf("mock"),
				]),
				"e2e/renamed.test.ts": mockTestOf("test", [
					"\tconst { mock: spy } = context;",
					readOf("spy"),
				]),
			}),
		);
	});
});

describe("worker boundary", { concurrency: true }, () => {
	const platform = 'export const platform = "container";\n';

	test("happy case: accepts a worker that imports from client, and a factory outside the worker that imports from agent", async () => {
		const result = await gate({
			"agent/src/platform.ts": platform,
			"client/src/platform.ts":
				'export { platform } from "../../agent/src/platform.ts";\n',
			"client/src/worker/coder.ts":
				'export { platform } from "../platform.ts";\n',
		});
		accept(result);
	});

	test("edge case: refuses each import of a worker from agent", async () => {
		await refuseEach(
			refusalListOf(workerReason, {
				"client/src/worker/package.ts":
					'export { platform } from "@kanthord/agent/src/platform.ts";\n',
				"client/src/worker/root.ts":
					'export { platform } from "@kanthord/agent";\n',
				"client/src/worker/relative.ts":
					'export { platform } from "../../../agent/src/platform.ts";\n',
				"client/src/worker/deep/detour.ts":
					'export { platform } from "../../../../client/../agent/src/platform.ts";\n',
				"client/src/worker/dynamic.ts":
					'export const load = () => import("../../../agent/src/platform.ts");\n',
			}),
			{ "agent/src/platform.ts": platform },
		);
	});
});

describe("sync method", { concurrency: true }, () => {
	const asyncSource = lineListOf(
		'import { spawn } from "node:child_process";',
		'import { constants } from "node:fs";',
		'import { readFile } from "node:fs/promises";',
		"export const used = [constants, readFile, spawn];",
	);
	const syncSource = lineListOf(
		'import { readFileSync } from "node:fs";',
		'export const read = (): string => readFileSync("answer.txt", "utf8");',
	);

	test("happy case: accepts the async methods of node:fs and node:child_process in each program", async () => {
		accept(
			await gate({
				"agent/src/extra.ts": asyncSource,
				"client/src/extra.ts": asyncSource,
				"contracts/src/extra.ts": asyncSource,
			}),
		);
	});

	test("edge case: accepts a sync method in e2e, in checks, outside the programs and in a test file of a program", async () => {
		accept(
			await gate({
				"e2e/extra.ts": syncSource,
				"checks/extra.ts": syncSource,
				"src/extra.ts": syncSource,
				"client/src/extra.test.ts": lineListOf(
					assertImport,
					'import { readFileSync } from "node:fs";',
					testImport,
					"",
					'test("happy case: the file is read", () => {',
					'	assert.equal(typeof readFileSync, "function");',
					"});",
				),
				[listPath]: listOf([
					{
						path: "client/src/extra.test.ts",
						kind: "unit",
						reason: "No program reads the file.",
					},
				]),
			}),
		);
	});

	test("edge case: refuses each sync method and each whole import of node:fs or node:child_process in a program", async () => {
		await refuseEach([
			...refusalListOf(syncReason, {
				"client/src/named.ts": syncSource,
				"contracts/src/renamed.ts": lineListOf(
					'import { readFileSync as read } from "fs";',
					"export const used = read;",
				),
				"agent/src/child.ts": lineListOf(
					'import { execFileSync } from "child_process";',
					"export const used = execFileSync;",
				),
			}),
			...refusalListOf(wholeReason, {
				"client/src/default.ts": lineListOf(
					'import fs from "node:fs";',
					"export const used = fs;",
				),
				"client/src/namespace.ts": lineListOf(
					'import * as child from "node:child_process";',
					"export const used = child;",
				),
				"agent/src/dynamic.ts":
					'export const load = () => import("node:fs");\n',
				"contracts/src/builtin.ts":
					'export const load = () => process.getBuiltinModule("fs");\n',
			}),
			...refusalListOf(reExportReason, {
				"client/src/re-export.ts": 'export { readFileSync } from "node:fs";\n',
				"agent/src/re-export-all.ts": 'export * from "child_process";\n',
				"contracts/src/re-export-whole.ts": 'export * as fs from "node:fs";\n',
			}),
		]);
	});
});

describe("input check", { concurrency: true }, () => {
	test("happy case: accepts a door that parses each parameter first, and a function or method that trusts its parameters", async () => {
		accept(
			await gate({
				"contracts/src/door.ts": lineListOf(
					zodImport,
					"",
					nameSchema,
					"const Pair = z.strictObject({ left: z.number(), right: z.number() });",
					"",
					"const trimmed = (text: string): string => text.trim();",
					"",
					"export const lengthOf = (text: string): number => z.parse(Name, text).length;",
					"",
					"export const sumOf = (left: number, right: number): number => {",
					"\tconst pair = z.parse(Pair, { left, right });",
					"\treturn pair.left + pair.right;",
					"};",
					"",
					"export function nameOf(value: unknown): string {",
					"\tconst result = z.safeParse(Name, value);",
					'\treturn result.success ? trimmed(result.data) : "";',
					"}",
				),
				"agent/src/door.ts": lineListOf(
					'import * as zod from "zod";',
					'import { z as schema } from "zod";',
					"",
					"export const lengthOf = (text: string): number =>",
					"\tzod.parse(zod.string(), text).length;",
					"",
					"export const sizeOf = (text: string): number =>",
					"\tschema.parse(schema.string(), text).length;",
				),
				"client/src/door.ts": lineListOf(
					zodImport,
					"",
					nameSchema,
					"",
					"export class Greeter {",
					"\treadonly #name: string;",
					"",
					"\tconstructor(name: string) {",
					"\t\tthis.#name = z.parse(Name, name);",
					"\t}",
					"",
					"\tgreet(other: string): string {",
					"\t\treturn this.#joined(z.parse(Name, other));",
					"\t}",
					"",
					"\tprotected farewell(other: string): string {",
					"\t\treturn this.#joined(z.parse(z.string(), other));",
					"\t}",
					"",
					"\t#joined(other: string): string {",
					'\t\treturn this.shout([this.#name, other].join(" "));',
					"\t}",
					"",
					"\tprivate shout(text: string): string {",
					"\t\treturn text.toUpperCase();",
					"\t}",
					"}",
				),
			}),
		);
	});

	test("edge case: accepts a door outside the programs or in a test file, and a door with no parameter or an unused one", async () => {
		accept(
			await gate({
				"src/door.ts": untrusted,
				"e2e/door.ts": untrusted,
				"checks/door.ts": untrusted,
				"client/src/door.test.ts": lineListOf(
					assertImport,
					testImport,
					"",
					"export const echo = (text: string): string => text;",
					"",
					'test("happy case: echo returns its input", () => {',
					'\tassert.equal(echo("one"), "one");',
					"});",
				),
				[listPath]: listOf([
					{
						path: "client/src/door.test.ts",
						kind: "unit",
						reason: "No program echoes a text.",
					},
				]),
				"agent/src/door.ts": lineListOf(
					"export const now = (): number => Date.now();",
					"export const zero = (_value: unknown): number => 0;",
				),
			}),
		);
	});

	test("edge case: refuses each door whose parameter is not first parsed", async () => {
		await refuseEach(
			refusalListOf(inputReason, {
				"contracts/src/arrow.ts": untrusted,
				"contracts/src/used-first.ts": lineListOf(
					zodImport,
					"",
					nameSchema,
					"export function echo(text: string): string {",
					"\tconsole.log(text);",
					"\treturn z.parse(Name, text);",
					"}",
				),
				"contracts/src/named.ts": lineListOf(
					"const echo = (text: string): string => text;",
					"export { echo as said };",
				),
				"contracts/src/default.ts":
					"export default (text: string): string => text;\n",
				"contracts/src/method-form.ts": verifiedOf("Name.parse(text)"),
				"contracts/src/local-z.ts": lineListOf(
					"const z = {",
					"\tparse: (_schema: unknown, value: string): string => value,",
					"};",
					"export const echo = (text: string): string => z.parse(0, text);",
				),
				"contracts/src/builtin.ts": lineListOf(
					"export const read = (text: string): unknown => JSON.parse(text);",
				),
				"contracts/src/wrapped.ts": lineListOf(
					zodImport,
					"",
					nameSchema,
					"export const echo = (text: string): string =>",
					"\tz.parse(Name, text.trim());",
				),
				"contracts/src/helper.ts": lineListOf(
					zodImport,
					"",
					nameSchema,
					"const checked = (text: string): string => z.parse(Name, text);",
					"export const echo = (text: string): string => checked(text);",
				),
				"contracts/src/destructured.ts": lineListOf(
					"export interface EchoParams {",
					"\ttext: string;",
					"}",
					"export const echo = ({ text }: EchoParams): string => text;",
				),
				"client/src/method.ts": lineListOf(
					"export class Echo {",
					"\tsay(text: string): string {",
					"\t\treturn text;",
					"\t}",
					"}",
				),
				"client/src/protected.ts": lineListOf(
					"export class Echo {",
					"\tprotected say(text: string): string {",
					"\t\treturn text;",
					"\t}",
					"}",
				),
				"client/src/static.ts": lineListOf(
					"export class Echo {",
					"\tstatic say(text: string): string {",
					"\t\treturn text;",
					"\t}",
					"}",
				),
				"client/src/constructor.ts": lineListOf(
					"export class Echo {",
					"\treadonly #text: string;",
					"",
					"\tconstructor(text: string) {",
					"\t\tthis.#text = text;",
					"\t}",
					"",
					"\tget text(): string {",
					"\t\treturn this.#text;",
					"\t}",
					"}",
				),
				"client/src/setter.ts": lineListOf(
					"export class Echo {",
					'\t#text = "";',
					"",
					"\tset text(text: string) {",
					"\t\tthis.#text = text;",
					"\t}",
					"",
					"\tget text(): string {",
					"\t\treturn this.#text;",
					"\t}",
					"}",
				),
				"client/src/property.ts": lineListOf(
					"export class Echo {",
					"\tsay = (text: string): string => text;",
					"}",
				),
				"agent/src/inner.ts": lineListOf(
					"class Echo {",
					"\tsay(text: string): string {",
					"\t\treturn text;",
					"\t}",
					"}",
					"",
					"export const echo = new Echo();",
				),
			}),
		);
	});

	test("edge case: refuses a parse whose schema is not a zod schema", async () => {
		refuse(
			await gate({
				"contracts/src/fake.ts": verifiedOf("z.parse([Name], text)"),
			}),
			/contracts\/src\/fake\.ts\(4,55\): error TS2739: Type .ZodString\[\]. is missing the following properties from type .\$ZodType/,
		);
	});
});

describe("happy case first", { concurrency: true }, () => {
	test("happy case: accepts a file and a suite that start with their happy case", async () => {
		const result = await gate({
			"e2e/extra.test.ts": lineListOf(
				assertImport,
				'import { describe, it, test } from "node:test";',
				"",
				...caseOf("test", happyTitle),
				"",
				...caseOf("test", edgeTitle),
				"",
				'describe("suite", () => {',
				...indent(caseOf("it", happyTitle)),
				"",
				...indent(caseOf("test.skip", edgeTitle)),
				"",
				'\tdescribe("inner suite", () => {',
				...indent(indent(caseOf("test", happyTitle))),
				"\t});",
				"});",
			),
		});
		accept(result);
		assert.match(result.output, /pass 5/);
		assert.match(result.output, /skipped 1/);
	});

	test("edge case: refuses each title and each order that breaks a rule", async () => {
		await refuseEach([
			{
				path: "e2e/no-prefix.test.ts",
				source: testSourceOf(...caseOf("test", '"one is one"')),
				reason: titleReason,
			},
			{
				path: "e2e/no-description.test.ts",
				source: testSourceOf(...caseOf("test", '"happy case: "')),
				reason: titleReason,
			},
			{
				path: "e2e/template.test.ts",
				source: testSourceOf(
					'const name = "one";',
					"",
					...caseOf("test", "`happy case: $".concat("{name} is one`")),
				),
				reason: titleReason,
			},
			{
				path: "e2e/alias.test.ts",
				source: lineListOf(
					...importOf("{ test as check }"),
					...caseOf("check", '"one is one"'),
				),
				reason: titleReason,
			},
			{
				path: "e2e/default.test.ts",
				source: lineListOf(
					...importOf("check"),
					...caseOf("check", '"one is one"'),
				),
				reason: titleReason,
			},
			{
				path: "e2e/namespace.test.ts",
				source: lineListOf(
					...importOf("* as runner"),
					...caseOf("runner.it", '"one is one"'),
				),
				reason: titleReason,
			},
			{
				path: "e2e/skip.test.ts",
				source: testSourceOf(...caseOf("test.skip", '"one is one"')),
				reason: titleReason,
			},
			{
				path: "e2e/edge-first.test.ts",
				source: testSourceOf(...caseOf("test", edgeTitle)),
				reason: firstTestReason,
			},
			{
				path: "e2e/edge-first-in-suite.test.ts",
				source: lineListOf(
					...importOf("{ describe, test }"),
					...caseOf("test", happyTitle),
					"",
					'describe("suite", () => {',
					...indent(caseOf("test", edgeTitle)),
					"});",
				),
				reason: firstTestReason,
			},
			{
				path: "e2e/two-happy.test.ts",
				source: testSourceOf(
					...caseOf("test", happyTitle),
					"",
					...caseOf("test", '"happy case: two is two"'),
				),
				reason: oneHappyCaseReason,
			},
		]);
	});

	test("edge case: refuses each test outside the top level of a file or of a suite", async () => {
		const namedCase = caseOf("test", "`happy case: $".concat("{name}`"));
		await refuseEach(
			refusalListOf(placeReason, {
				"e2e/loop.test.ts": testSourceOf(
					'for (const name of ["one", "two"]) {',
					...indent(namedCase),
					"}",
				),
				"e2e/helper.test.ts": testSourceOf(
					"const declare = (name: string): void => {",
					...indent(namedCase),
					"};",
					"",
					'declare("one");',
				),
				"e2e/callback.test.ts": testSourceOf(
					'["one", "two"].map((name) =>',
					...indent(namedCase).slice(0, -1),
					"\t}),",
					");",
				),
				"e2e/branch.test.ts": testSourceOf(
					"if (process.env.CI === undefined) {",
					...indent(caseOf("test", happyTitle)),
					"}",
				),
				"e2e/nested.test.ts": testSourceOf(
					'test("happy case: one is one", () => {',
					...indent(caseOf("test", edgeTitle)),
					"});",
				),
				"e2e/suite-loop.test.ts": lineListOf(
					assertImport,
					'import { describe, test } from "node:test";',
					"",
					'for (const name of ["one", "two"]) {',
					"\tdescribe(name, () => {",
					...indent(indent(caseOf("test", happyTitle))),
					"\t});",
					"}",
				),
			}),
		);
	});
});

describe("linear branch", { concurrency: true }, () => {
	test("happy case: accepts guards that return early, and then the happy case", async () => {
		accept(
			await gate({
				"src/guard.ts": lineListOf(
					"export const signOf = (value: number): string => {",
					"\tif (Number.isNaN(value)) {",
					'\t\tthrow new TypeError("The value is not a number.");',
					"\t}",
					"\tif (value < 0) {",
					'\t\treturn "negative";',
					"\t}",
					'\treturn value === 0 ? "zero" : "positive";',
					"};",
				),
				"src/sequence.ts": valueListFunctionOf(
					...logIfSeveral,
					"for (const value of valueList) {",
					"\tconsole.log(value);",
					"}",
				),
				"src/switch.ts": lineListOf(
					"export const nameOf = (code: number): string => {",
					"\tswitch (code) {",
					"\t\tcase 0:",
					'\t\t\treturn "zero";',
					"\t\tdefault:",
					'\t\t\treturn "other";',
					"\t}",
					"};",
				),
				"src/try.ts": lineListOf(
					"export const parse = (text: string): unknown => {",
					"\ttry {",
					"\t\treturn JSON.parse(text);",
					"\t} catch {",
					"\t\treturn undefined;",
					"\t}",
					"};",
				),
			}),
		);
	});

	test("edge case: accepts a function that a call receives, and a branch inside it", async () => {
		accept(
			await gate({
				"src/callback.ts": valueListFunctionOf(
					"for (const value of valueList) {",
					"\tqueueMicrotask(() => {",
					"\t\tif (value > 0) {",
					"\t\t\tconsole.log(value);",
					"\t\t}",
					"\t});",
					"}",
				),
				"src/handler.ts": lineListOf(
					"export const guard = (target: object): object =>",
					"\tnew Proxy(target, {",
					"\t\tget(inner, key): unknown {",
					"\t\t\treturn Reflect.get(inner, key);",
					"\t\t},",
					"\t\thas: (inner, key): boolean => Reflect.has(inner, key),",
					"\t});",
				),
				"src/member.ts": lineListOf(
					"export class Box {",
					"\twidth = 0;",
					"",
					"\tgrow(step: number): number {",
					"\t\tif (step < 0) {",
					"\t\t\treturn this.width;",
					"\t\t}",
					"\t\tthis.width += step;",
					"\t\treturn this.width;",
					"\t}",
					"}",
				),
				"src/accessor.ts": lineListOf(
					"export const sized = (target: object): object =>",
					"\tObject.assign(target, {",
					"\t\tget size(): number {",
					"\t\t\treturn 1;",
					"\t\t},",
					"\t\tset size(value: number) {",
					"\t\t\tconsole.log(value);",
					"\t\t},",
					"\t});",
				),
			}),
		);
	});

	test("edge case: accepts an if inside each kind of loop", async () => {
		accept(
			await gate({
				"src/if-in-for-of.ts": valueListFunctionOf(
					"for (const value of valueList) {",
					"\tif (value > 0) {",
					"\t\tcontinue;",
					"\t}",
					"\tconsole.log(value);",
					"}",
				),
				"src/if-in-for-in.ts": valueListFunctionOf(
					"for (const key in valueList) {",
					...indent(logIfSeveral),
					"\tconsole.log(key);",
					"}",
				),
				"src/if-in-for.ts": valueListFunctionOf(
					"for (let step = 0; step < 2; step += 1) {",
					...indent(logIfSeveral),
					"}",
				),
				"src/if-in-while.ts": valueListFunctionOf(
					"while (valueList.length > 0) {",
					...indent(logIfSeveral),
					"\tvalueList.pop();",
					"}",
				),
				"src/if-in-do-while.ts": valueListFunctionOf(
					"do {",
					...indent(logIfSeveral),
					"\tvalueList.pop();",
					"} while (valueList.length > 0);",
				),
			}),
		);
	});

	test("edge case: refuses each else, each nested ternary and each branch inside a branch", async () => {
		const logIfAny = ["if (valueList.length > 0) {", "\tconsole.log(1);"];
		await refuseEach([
			{
				path: "src/else-in-for.ts",
				source: valueListFunctionOf(
					"for (const value of valueList) {",
					"\tif (value > 0) {",
					"\t\tconsole.log(1);",
					"\t} else {",
					"\t\tconsole.log(0);",
					"\t}",
					"}",
				),
				reason: elseReason,
			},
			{
				path: "src/else.ts",
				source: valueListFunctionOf(
					...logIfAny,
					"} else {",
					"\tconsole.log(0);",
					"}",
				),
				reason: elseReason,
			},
			{
				path: "src/else-if.ts",
				source: valueListFunctionOf(
					...logIfAny,
					"} else if (valueList.length > 1) {",
					"\tconsole.log(2);",
					"}",
				),
				reason: elseReason,
			},
			{
				path: "src/ternary.ts",
				source: lineListOf(
					"export const signOf = (value: number): string =>",
					'\tvalue < 0 ? "negative" : value === 0 ? "zero" : "positive";',
				),
				reason: nestedTernaryReason,
			},
			...refusalListOf(nestedBranchReason, {
				"src/if-in-if.ts": valueListFunctionOf(
					"if (valueList.length > 0) {",
					...indent(logIfSeveral),
					"}",
				),
				"src/if-in-if-in-for.ts": valueListFunctionOf(
					"for (const value of valueList) {",
					"\tif (value > 0) {",
					...indent(indent(logIfSeveral)),
					"\t}",
					"}",
				),
				"src/switch-in-for.ts": valueListFunctionOf(
					"for (const value of valueList) {",
					"\tswitch (value) {",
					"\t\tcase 0:",
					"\t\t\tbreak;",
					"\t\tdefault:",
					"\t\t\tconsole.log(value);",
					"\t}",
					"}",
				),
				"src/try-in-for.ts": valueListFunctionOf(
					"for (const value of valueList) {",
					"\ttry {",
					"\t\tconsole.log(value);",
					"\t} catch {",
					"\t\tvalueList.pop();",
					"\t}",
					"}",
				),
				"src/for-of-in-if.ts": valueListFunctionOf(
					"if (valueList.length > 1) {",
					"\tfor (const value of valueList) {",
					"\t\tconsole.log(value);",
					"\t}",
					"}",
				),
				"src/for-in-in-if.ts": valueListFunctionOf(
					"if (valueList.length > 1) {",
					"\tfor (const key in valueList) {",
					"\t\tconsole.log(key);",
					"\t}",
					"}",
				),
				"src/for-in-if.ts": valueListFunctionOf(
					"if (valueList.length > 1) {",
					"\tfor (let step = 0; step < 2; step += 1) {",
					"\t\tconsole.log(step);",
					"\t}",
					"}",
				),
				"src/while-in-if.ts": valueListFunctionOf(
					"if (valueList.length > 1) {",
					"\twhile (valueList.length > 0) {",
					"\t\tvalueList.pop();",
					"\t}",
					"}",
				),
				"src/do-while-in-if.ts": valueListFunctionOf(
					"if (valueList.length > 1) {",
					"\tdo {",
					"\t\tvalueList.pop();",
					"\t} while (valueList.length > 0);",
					"}",
				),
				"src/for-in-for.ts": valueListFunctionOf(
					"for (const value of valueList) {",
					"\tfor (const other of valueList) {",
					"\t\tconsole.log(value + other);",
					"\t}",
					"}",
				),
				"src/if-in-switch.ts": valueListFunctionOf(
					"switch (valueList.length) {",
					"\tcase 0:",
					"\t\tbreak;",
					"\tdefault:",
					...indent(indent(logIfSeveral)),
					"}",
				),
				"src/switch-in-if.ts": valueListFunctionOf(
					"if (valueList.length > 1) {",
					"\tswitch (valueList.length) {",
					"\t\tcase 2:",
					"\t\t\tbreak;",
					"\t\tdefault:",
					"\t\t\tconsole.log(valueList);",
					"\t}",
					"}",
				),
				"src/if-in-try.ts": valueListFunctionOf(
					"try {",
					...indent(logIfSeveral),
					"} finally {",
					"\tvalueList.pop();",
					"}",
				),
				"src/if-in-catch.ts": valueListFunctionOf(
					"try {",
					"\tvalueList.pop();",
					"} catch {",
					...indent(logIfSeveral),
					"}",
				),
				"src/try-in-if.ts": valueListFunctionOf(
					"if (valueList.length > 1) {",
					"\ttry {",
					"\t\tvalueList.pop();",
					"\t} catch {",
					"\t\tconsole.log(valueList);",
					"\t}",
					"}",
				),
			}),
		]);
	});

	test("edge case: refuses each function inside a function that no call receives", async () => {
		const result = await refuseEach(
			refusalListOf(nestedFunctionReason, {
				"src/declaration.ts": valueFunctionOf(
					"function double(input: number): number {",
					"\treturn input * 2;",
					"}",
					"return double(value);",
				),
				"src/arrow.ts": valueFunctionOf(
					"const double = (input: number): number => input * 2;",
					"return double(value);",
				),
				"src/method.ts": valueFunctionOf(
					"const handler = {",
					"\tdouble(): number {",
					"\t\treturn value * 2;",
					"\t},",
					"};",
					"return handler.double();",
				),
				"src/returned.ts": lineListOf(
					"export const adderOf = (step: number): ((value: number) => number) => {",
					"\treturn (value) => value + step;",
					"};",
				),
				"src/in-callback.ts": lineListOf(
					"export const doubleList = [1].map((value) => {",
					"\tconst double = (input: number): number => input * 2;",
					"\treturn double(value);",
					"});",
				),
				"e2e/extra.test.ts": testSourceOf(
					'test("happy case: two is twice one", () => {',
					"\tconst double = (input: number): number => input * 2;",
					"\tassert.equal(double(1), 2);",
					"});",
				),
				"src/function-expression.ts": lineListOf(
					"export const run = (value: number): number[] => {",
					"\tconst count = function* (): Generator<number> {",
					"\t\tyield value;",
					"\t};",
					"\treturn [...count()];",
					"};",
				),
				"src/default.ts": lineListOf(
					"export default function (value: number): number {",
					"\tconst double = (input: number): number => input * 2;",
					"\treturn double(value);",
					"}",
				),
				"src/getter.ts": valueFunctionOf(
					"const holder = {",
					"\tget double(): number {",
					"\t\treturn value * 2;",
					"\t},",
					"};",
					"return holder.double;",
				),
				"src/setter.ts": valueFunctionOf(
					"const holder = {",
					"\ttotal: 0,",
					"\tset step(input: number) {",
					"\t\tthis.total += input;",
					"\t},",
					"};",
					"holder.step = value;",
					"return holder.total;",
				),
				"src/class-method.ts": boxFunctionOf(
					"grow(step: number): number {",
					"\treturn width + step;",
					"}",
				),
				"src/class-constructor.ts": boxFunctionOf(
					"constructor() {",
					"\tthis.width = width;",
					"}",
					"width: number;",
				),
				"src/class-getter.ts": boxFunctionOf(
					"get double(): number {",
					"\treturn width * 2;",
					"}",
				),
				"src/class-setter.ts": boxFunctionOf(
					"set step(value: number) {",
					"\tthis.total = width + value;",
					"}",
					"total = 0;",
				),
				"src/class-static-block.ts": boxFunctionOf(
					"static {",
					"\tBox.width = width;",
					"}",
					"static width = 0;",
					"height = 0;",
				),
			}),
		);
		const classMemberPlaceList = [
			"src/class-method.ts:3:3",
			"src/class-constructor.ts:3:3",
			"src/class-getter.ts:3:3",
			"src/class-setter.ts:3:3",
			"src/class-static-block.ts:3:3",
		];
		for (const place of classMemberPlaceList) {
			assert.ok(result.output.includes(`${place} plugin`), result.output);
		}
	});
});

describe("function parameter", { concurrency: true }, () => {
	test("happy case: accepts a rule table, promise resolvers kept in a record, a port interface in a params type, and a function passed to a call", async () => {
		accept(
			await gate({
				"src/rule.ts": lineListOf(
					"type Rule = (value: number) => string | undefined;",
					"",
					'const positive: Rule = (value) => (value > 0 ? undefined : "not_positive");',
					"",
					"const ruleList: Rule[] = [positive];",
					"",
					"export const reasonListOf = (value: number): string[] =>",
					"\truleList.flatMap((rule) => rule(value) ?? []);",
				),
				"src/pending.ts": lineListOf(
					"interface Pending {",
					"\tresolve: (value: number) => void;",
					"\treject: (reason: unknown) => void;",
					"}",
					"",
					"const pendingList: Pending[] = [];",
					"",
					"export const wait = (): Promise<number> =>",
					"\tnew Promise<number>((resolve, reject) => {",
					"\t\tpendingList.push({ resolve, reject });",
					"\t});",
					"",
					"export const settle = (value: number): void => {",
					"\tpendingList.shift()?.resolve(value);",
					"};",
				),
				"src/port.ts": lineListOf(
					"export interface Scanner {",
					"\tscan(text: string): string[];",
					"}",
					"",
					"export interface ScanParams {",
					"\tscanner: Scanner;",
					"\ttext: string;",
					"}",
					"",
					"export const scanOf = (params: ScanParams): string[] =>",
					"\tparams.scanner.scan(params.text);",
				),
				"src/call.ts": lineListOf(
					"export const doubleListOf = (valueList: number[]): number[] =>",
					"\tvalueList.map((value: number) => value * 2);",
					"",
					"export const later = (): Promise<number> =>",
					"\tnew Promise((settle: (value: number) => void) => {",
					"\t\tsettle(1);",
					"\t});",
				),
			}),
		);
	});

	test("edge case: refuses a function in a params type, in a params schema and as a parameter, through a function type and through an alias of the same file", async () => {
		await refuseEach([
			...refusalListOf(functionFieldReason, {
				"src/params-field.ts": lineListOf(
					"export interface FieldParams {",
					"\tdone: () => void;",
					"}",
				),
				"src/params-alias.ts": lineListOf(
					"type Done = (() => void) | undefined;",
					"",
					"export interface AliasParams {",
					"\tdone: Done;",
					"}",
				),
				"src/params-method.ts": lineListOf(
					"export interface MethodParams {",
					"\tdone(): void;",
					"}",
				),
			}),
			...refusalListOf(functionSchemaReason, {
				"src/params-schema.ts": lineListOf(
					'import { z } from "zod";',
					"",
					"export const SchemaParams = z.object({",
					"\tdone: z.custom<() => void>(),",
					"});",
				),
			}),
			...refusalListOf(functionParameterReason, {
				"src/parameter.ts": lineListOf(
					"export const run = (work: () => void): void => {",
					"\twork();",
					"};",
				),
				"src/parameter-alias.ts": lineListOf(
					"type Work = () => void;",
					"",
					"type Job = Work;",
					"",
					"export const run = (job: Job): void => {",
					"\tjob();",
					"};",
				),
				"src/parameter-union.ts": lineListOf(
					"export const run = (work: (() => void) | undefined): void => {",
					"\twork?.();",
					"};",
				),
				"src/parameter-method.ts": lineListOf(
					"export class Runner {",
					"\trun(work: () => void): void {",
					"\t\twork();",
					"\t}",
					"}",
				),
				"src/parameter-type.ts":
					"export type Wrap = (work: () => void) => void;\n",
			}),
		]);
	});
});

describe("commit", { concurrency: true }, () => {
	const semantic = {
		branch: "feat/#1-init",
		message: "feat: add hat wobble",
		fileByPath: {},
	};

	test("happy case: accepts a semantic message on a semantic branch and on main", async () => {
		using project = projectDirectory();
		const directory = project.path;
		await writeRepository(directory);
		accept(await commitIn(directory, semantic));
		accept(
			await commitIn(directory, {
				branch: "fix/#2-lease",
				message: "fix(server): refuse an expired lease",
				fileByPath: {},
			}),
		);
		accept(
			await commitIn(directory, {
				branch: "main",
				message: "docs: add the plan",
				fileByPath: {},
			}),
		);
	});

	test("edge case: refuses each message and each branch that breaks a rule", async () => {
		const attemptList: Attempt[] = [
			{ ...semantic, message: "add hat wobble", reason: subjectReason },
			{
				...semantic,
				message: "feature: add hat wobble",
				reason: subjectReason,
			},
			{ ...semantic, message: "feat: add hat\rwobble", reason: subjectReason },
			{ ...semantic, branch: "feat/init", reason: branchReason },
			{ ...semantic, branch: "skeleton", reason: branchReason },
		];
		using project = projectDirectory();
		const directory = project.path;
		await writeRepository(directory);
		for (const attempt of attemptList) {
			refuse(await commitIn(directory, attempt), attempt.reason);
		}
	});

	test("edge case: accepts a change that fails the gate, and does not run the gate", async () => {
		using project = projectDirectory();
		const directory = project.path;
		await writeRepository(directory);
		const result = await commitIn(directory, {
			...semantic,
			fileByPath: {
				"e2e/extra.test.ts": failingTest,
				"src/extra.ts": "// note\nexport const extra = 1;\n",
			},
		});
		accept(result);
		assert.equal(gateRunCountOf(result.output), 0, result.output);
	});
});

const pushFrom = async (
	directory: string,
	attempt: CommitAttempt,
): Promise<Run> => {
	accept(
		await git(directory, ["switch", "--quiet", "-C", attempt.branch, "main"]),
	);
	accept(await commitIn(directory, attempt));
	return push(directory, [attempt.branch]);
};

describe("push", { concurrency: true }, () => {
	const semantic = {
		branch: "feat/#1-init",
		message: "feat: add hat wobble",
		fileByPath: {},
	};

	test("happy case: accepts a push whose tip passes the gate", async () => {
		using project = projectDirectory();
		const directory = project.path;
		await writeRepository(directory);
		using remote = remoteDirectory();
		await addRemote(directory, remote.path);
		accept(
			await commitIn(directory, {
				...semantic,
				fileByPath: { "e2e/extra.test.ts": passingTest },
			}),
		);
		const result = await push(directory, [semantic.branch]);
		accept(result);
		assert.equal(gateRunCountOf(result.output), 1, result.output);
		assert.match(result.output, /with the full scope/);
		assert.doesNotMatch(result.output, /fatal:/);
	});

	test("edge case: runs the gate once per pushed tree, and not on an earlier commit nor on a deletion", async () => {
		using project = projectDirectory();
		const directory = project.path;
		await writeRepository(directory);
		using remote = remoteDirectory();
		await addRemote(directory, remote.path);
		accept(
			await commitIn(directory, {
				...semantic,
				fileByPath: { "e2e/extra.test.ts": failingTest },
			}),
		);
		accept(
			await commitIn(directory, {
				...semantic,
				fileByPath: { "e2e/extra.test.ts": passingTest },
			}),
		);
		accept(await git(directory, ["branch", "feat/#2-same"]));
		const pushed = await push(directory, [semantic.branch, "feat/#2-same"]);
		accept(pushed);
		assert.equal(gateRunCountOf(pushed.output), 1, pushed.output);
		const deleted = await push(directory, ["--delete", semantic.branch]);
		accept(deleted);
		assert.equal(gateRunCountOf(deleted.output), 0, deleted.output);
	});

	test("edge case: judges the pushed tip and not the working files, and refuses a tip that fails the gate", async () => {
		using project = projectDirectory();
		const directory = project.path;
		await writeRepository(directory);
		using remote = remoteDirectory();
		await addRemote(directory, remote.path);
		accept(
			await commitIn(directory, {
				...semantic,
				fileByPath: { "e2e/extra.test.ts": failingTest },
				unstagedFileByPath: { "e2e/extra.test.ts": passingTest },
			}),
		);
		refuse(await push(directory, [semantic.branch]), pushReason);
		accept(
			await commitIn(directory, {
				...semantic,
				fileByPath: { "src/extra.ts": "// note\nexport const extra = 1;\n" },
				unstagedFileByPath: { "src/extra.ts": cleanSource },
			}),
		);
		refuse(
			await push(directory, [semantic.branch]),
			/A code comment is forbidden/,
		);
		accept(
			await commitIn(directory, {
				...semantic,
				unstagedFileByPath: { "e2e/extra.test.ts": failingTest },
			}),
		);
		accept(await push(directory, [semantic.branch]));
	});

	test("edge case: runs the document tests for a push of documents, the static checks and the changed tests for a push of E2E tests, and the full gate for any other push", async () => {
		using project = projectDirectory();
		const directory = project.path;
		await writeRepository(directory);
		using remote = remoteDirectory();
		await addRemote(directory, remote.path);
		accept(
			await commitIn(directory, {
				branch: "main",
				message: "chore: add the base",
				fileByPath: {
					"e2e/skills.test.ts": docTest,
					"e2e/code.test.ts": codeTest,
				},
			}),
		);
		accept(
			await git(directory, [
				"push",
				"--quiet",
				"--no-verify",
				"origin",
				"main",
			]),
		);
		const doc = await pushFrom(directory, {
			branch: "docs/#1-plan",
			message: "docs: add the plan",
			fileByPath: {
				"docs/plan.md": "# Plan\n",
				"AGENTS.md": "# Agents\n",
				".agents/skills/probe/SKILL.md": "---\nname: probe\n---\n",
			},
		});
		accept(doc);
		assert.match(doc.output, /with the doc scope/);
		assert.match(doc.output, /the documents hold/);
		assert.doesNotMatch(doc.output, /the code holds/);
		assert.doesNotMatch(doc.output, /Checked \d+ files/);
		refuse(
			await pushFrom(directory, {
				branch: "test/#2-extra",
				message: "test: add a test",
				fileByPath: {
					"e2e/extra.test.ts": `// note\n${passingTest}`,
				},
			}),
			/A code comment is forbidden/,
		);
		const tested = await pushFrom(directory, {
			branch: "test/#2-extra",
			message: "test: add a test",
			fileByPath: {
				"e2e/extra.test.ts": passingTest,
				"docs/plan.md": "# Plan\n",
			},
		});
		accept(tested);
		assert.match(tested.output, /with the test scope/);
		assert.match(tested.output, /pass 1/);
		assert.doesNotMatch(tested.output, /the code holds|the documents hold/);
		const code = await pushFrom(directory, {
			branch: "feat/#3-code",
			message: "feat: add the code",
			fileByPath: { "docs/extra.ts": cleanSource, "docs/plan.md": "# Plan\n" },
		});
		refuse(code, /The gate fails on refs\/heads\/feat\/#3-code at /);
		assert.match(code.output, /with the full scope/);
		assert.match(code.output, /the code holds/);
	});
});

const installFileByPath = (): FileByPath =>
	Object.fromEntries(
		installFileList.map((path) => [
			path,
			readFileSync(join(repository, path), "utf8"),
		]),
	);

const worktree = (directory: string, argumentList: string[]): Promise<Run> =>
	run({
		directory,
		command: "node",
		argumentList: ["--run", "worktree", "--", ...argumentList],
	});

const pushMain = async (directory: string, message: string): Promise<void> => {
	accept(await git(directory, ["symbolic-ref", "HEAD", "refs/heads/main"]));
	accept(await git(directory, ["add", "--all"]));
	accept(await git(directory, ["commit", "--quiet", "--message", message]));
	accept(
		await git(directory, ["push", "--quiet", "--no-verify", "origin", "main"]),
	);
};

const writeWorkspace = (directory: string): void =>
	writeFileByPath(directory, {
		".gitignore": "node_modules\n.dev/\n",
		...installFileByPath(),
	});

const textOf = async (
	directory: string,
	argumentList: string[],
): Promise<string> => {
	const result = await git(directory, argumentList);
	accept(result);
	return result.output.trim();
};

const branchStateOf = async (directory: string): Promise<string[]> => [
	await textOf(directory, ["worktree", "list", "--porcelain"]),
	await textOf(directory, ["branch", "--list"]),
];

const withDependency = (directory: string): string => {
	const manifest = JSON.parse(
		readFileSync(join(directory, "package.json"), "utf8"),
	);
	return `${JSON.stringify({ ...manifest, dependencies: { "is-odd": "3.0.1" } }, null, "\t")}\n`;
};

describe("worktree", { concurrency: true }, () => {
	test("happy case: makes the worktree of a new branch from origin/main under .dev/, installs it, and its git hooks run", async () => {
		using project = projectDirectory();
		const directory = project.path;
		await writeRepository(directory);
		using remote = remoteDirectory();
		await addRemote(directory, remote.path);
		writeWorkspace(directory);
		await pushMain(directory, "chore: add the workspace");
		const pushed = await textOf(directory, ["rev-parse", "origin/main"]);
		accept(
			await git(directory, [
				"commit",
				"--quiet",
				"--allow-empty",
				"--message",
				"chore: keep a local commit",
			]),
		);
		const result = await worktree(directory, [worktreeBranch]);
		accept(result);
		const made = join(realpathSync(directory), ".dev", "7-sample");
		assert.ok(result.output.split("\n").includes(made), result.output);
		assert.equal(
			await textOf(made, ["branch", "--show-current"]),
			worktreeBranch,
		);
		assert.equal(await textOf(made, ["rev-parse", "HEAD"]), pushed);
		assert.ok(existsSync(join(made, "node_modules", ".bin", "biome")));
		refuse(
			await git(made, [
				"commit",
				"--allow-empty",
				"--message",
				"add hat wobble",
			]),
			subjectReason,
		);
		accept(
			await git(made, [
				"commit",
				"--quiet",
				"--allow-empty",
				"--message",
				"feat: add hat wobble",
			]),
		);
	});

	test("edge case: refuses a missing branch, a branch name that breaks the rule, a branch that exists and a worktree that pnpm cannot install, and leaves no worktree and no branch behind", async () => {
		using project = projectDirectory();
		const directory = project.path;
		await writeRepository(directory);
		using remote = remoteDirectory();
		await addRemote(directory, remote.path);
		writeWorkspace(directory);
		await pushMain(directory, "chore: add the workspace");
		accept(await worktree(directory, [worktreeBranch]));
		const made = await branchStateOf(directory);
		refuse(await worktree(directory, []), usageReason);
		refuse(await worktree(directory, ["feat/sample"]), branchReason);
		refuse(await worktree(directory, [worktreeBranch]), addReason);
		assert.deepEqual(await branchStateOf(directory), made);
		writeFileByPath(directory, { "package.json": withDependency(directory) });
		await pushMain(directory, "chore: add a dependency");
		const pushed = await branchStateOf(directory);
		refuse(await worktree(directory, ["feat/#8-broken"]), installReason);
		assert.deepEqual(await branchStateOf(directory), pushed);
		assert.equal(existsSync(join(directory, ".dev", "8-broken")), false);
	});
});
