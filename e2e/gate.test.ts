import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
	cpSync,
	mkdirSync,
	mkdtempSync,
	rmSync,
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

interface CommitParams {
	branch: string;
	message: string;
	fileByPath: FileByPath;
}

const repository = resolve(import.meta.dirname, "..");
const gateFileList = [
	"package.json",
	"biome.json",
	"tsconfig.json",
	"checks",
	".husky/pre-commit",
	".husky/commit-msg",
];
const suppression = ["biome", "ignore"].join("-");
const cleanSource = "export const answer = 42;\n";
const passingTest = [
	'import assert from "node:assert/strict";',
	'import { test } from "node:test";',
	'import { answer } from "./answer.ts";',
	"",
	'test("answer", () => {',
	"\tassert.equal(answer, 42);",
	"});",
	"",
].join("\n");
const sumParams = "export interface SumParams {\n\textra: number;\n}\n";

const environment = Object.fromEntries(
	Object.entries(process.env).filter(
		([key]) => key !== "NODE_TEST_CONTEXT" && !key.startsWith("GIT_"),
	),
);

const run = (params: RunParams): Run => {
	const result = spawnSync(params.command, params.argumentList, {
		cwd: params.directory,
		encoding: "utf8",
		env: environment,
	});
	return { status: result.status, output: `${result.stdout}${result.stderr}` };
};

const withProject = (
	fileByPath: FileByPath,
	use: (directory: string) => void,
): void => {
	const directory = mkdtempSync(join(tmpdir(), "kanthord-gate-"));
	try {
		for (const file of gateFileList) {
			cpSync(join(repository, file), join(directory, file), {
				recursive: true,
			});
		}
		symlinkSync(
			join(repository, "node_modules"),
			join(directory, "node_modules"),
		);
		const project = {
			"src/answer.ts": cleanSource,
			"src/answer.test.ts": passingTest,
			...fileByPath,
		};
		for (const [path, content] of Object.entries(project)) {
			mkdirSync(dirname(join(directory, path)), { recursive: true });
			writeFileSync(join(directory, path), content);
		}
		use(directory);
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
};

const gate = (fileByPath: FileByPath): Run => {
	let result: Run = { status: null, output: "" };
	withProject(fileByPath, (directory) => {
		result = run({
			directory,
			command: "pnpm",
			argumentList: ["run", "check"],
		});
	});
	return result;
};

const commit = (params: CommitParams): Run => {
	let result: Run = { status: null, output: "" };
	withProject(params.fileByPath, (directory) => {
		const git = (argumentList: string[]): Run =>
			run({ directory, command: "git", argumentList });
		git(["init", "--quiet", "--initial-branch", params.branch]);
		git(["config", "user.name", "gate"]);
		git(["config", "user.email", "gate@kanthord.test"]);
		run({ directory, command: "pnpm", argumentList: ["exec", "husky"] });
		writeFileSync(join(directory, ".gitignore"), "node_modules\n");
		git(["add", "--all"]);
		result = git(["commit", "--message", params.message]);
	});
	return result;
};

const refuse = (result: Run, reason: RegExp): void => {
	assert.notEqual(result.status, 0, result.output);
	assert.match(result.output, reason);
};

const accept = (result: Run): void => {
	assert.equal(result.status, 0, result.output);
};

describe("gate", { concurrency: true }, () => {
	test("accepts a clean project and runs its tests", () => {
		const result = gate({});
		accept(result);
		assert.match(result.output, /pass 1/);
	});

	test("refuses a line comment", () => {
		refuse(
			gate({ "src/extra.ts": "// note\nexport const extra = 1;\n" }),
			/A code comment is forbidden/,
		);
	});

	test("refuses a block comment", () => {
		refuse(
			gate({ "src/extra.ts": "export const extra = 1; /* note */\n" }),
			/A code comment is forbidden/,
		);
	});

	test("refuses a doc comment", () => {
		refuse(
			gate({ "src/extra.ts": "/** note */\nexport const extra = 1;\n" }),
			/A code comment is forbidden/,
		);
	});

	test("refuses a comment at the end of a file", () => {
		refuse(
			gate({ "src/extra.ts": "export const extra = 1;\n// note\n" }),
			/A code comment is forbidden/,
		);
	});

	test("refuses a linter suppression comment", () => {
		refuse(
			gate({
				"src/extra.ts": `// ${suppression} lint/plugin: silence\n// note\nexport const extra = 1;\n`,
			}),
			/a suppression comment is forbidden/,
		);
	});

	for (const directive of ["@ts-expect-error", "@ts-ignore", "@ts-nocheck"]) {
		test(`refuses a ${directive} comment`, () => {
			refuse(
				gate({
					"src/extra.ts": `// ${directive}\nexport const extra: number = "one";\n`,
				}),
				/A code comment is forbidden/,
			);
		});
	}

	test("accepts comment-like text that is not a comment", () => {
		accept(
			gate({
				"src/extra.ts": [
					"#!/usr/bin/env node",
					'export const line = "// text";',
					"export const block = `/* text */ $".concat("{line}`;"),
					"// allow-regex: the case needs a pattern that looks like a comment",
					"export const pattern = /\\/\\/text/;",
					"",
				].join("\n"),
			}),
		);
	});

	test("refuses a badly formatted file", () => {
		refuse(
			gate({ "src/extra.ts": "export const extra   =   1\n" }),
			/Formatter would have printed/,
		);
	});

	test("refuses a lint error", () => {
		refuse(
			gate({
				"src/extra.ts": "export const extra = (): void => {\n\tdebugger;\n};\n",
			}),
			/noDebugger/,
		);
	});

	test("refuses a type error", () => {
		refuse(
			gate({ "src/extra.ts": 'export const extra: number = "one";\n' }),
			/error TS2322/,
		);
	});

	test("refuses a failing test", () => {
		refuse(
			gate({
				"src/extra.test.ts": [
					'import assert from "node:assert/strict";',
					'import { test } from "node:test";',
					"",
					'test("extra", () => {',
					"\tassert.equal(1, 2);",
					"});",
					"",
				].join("\n"),
			}),
			/fail 1/,
		);
	});
});

describe("singular name", { concurrency: true }, () => {
	test("refuses a plural variable name", () => {
		refuse(
			gate({ "src/extra.ts": "export const items = [1];\n" }),
			/The name "items" holds the plural word "items"/,
		);
	});

	test("refuses a plural word inside a name", () => {
		refuse(
			gate({ "src/extra.ts": "export const filesIn = 1;\n" }),
			/The name "filesIn" holds the plural word "files"/,
		);
	});

	test("refuses an irregular plural", () => {
		refuse(
			gate({ "src/extra.ts": "export const children = [1];\n" }),
			/The name "children" holds the plural word "children"/,
		);
	});

	test("refuses a plural member of an interface", () => {
		refuse(
			gate({
				"src/extra.ts": "export interface Task {\n\tlabels: string;\n}\n",
			}),
			/The name "labels" holds the plural word "labels"/,
		);
	});

	test("refuses a plural key of a schema", () => {
		refuse(
			gate({
				"src/extra.ts": [
					'import { z } from "zod";',
					"",
					"export const Task = z.strictObject({ labels: z.string() });",
					"",
				].join("\n"),
			}),
			/The name "labels" holds the plural word "labels"/,
		);
	});

	test("accepts the named exceptions and a singular word that ends with s", () => {
		accept(
			gate({
				"src/extra.ts": [
					'import { z } from "zod";',
					"",
					"export const Task = z.strictObject({",
					"\tbindings: z.string(),",
					"\texternals: z.string(),",
					"\tstatus: z.int(),",
					"\tduration_ms: z.int(),",
					"});",
					"export const isReady = true;",
					"export const hasAccess = false;",
					"",
				].join("\n"),
			}),
		);
	});

	test("accepts a plural name that a library owns", () => {
		accept(
			gate({
				"src/extra.ts": [
					'import { parseArgs } from "node:util";',
					"",
					"export const argument = parseArgs({",
					'\toptions: { file: { type: "string" } },',
					"});",
					"",
				].join("\n"),
			}),
		);
	});

	test("refuses a plural key of a schema that the formatter breaks across lines", () => {
		refuse(
			gate({
				"src/extra.ts": [
					'import { z } from "zod";',
					"",
					"export const Task = z",
					"\t.strictObject({",
					"\t\tlabels: z.string(),",
					"\t\totherFieldWithAVeryLongNameToForceWrap: z.string(),",
					"\t})",
					"\t.describe(",
					'\t\t"a very long description that forces the chain to break across lines",',
					"\t);",
					"",
				].join("\n"),
			}),
			/The name "labels" holds the plural word "labels"/,
		);
	});

	test("refuses a plural key of an extended schema", () => {
		refuse(
			gate({
				"src/extra.ts": [
					'import { z } from "zod";',
					"",
					"export const Base = z.strictObject({ name: z.string() });",
					"export const Task = Base.extend({ labels: z.string() });",
					"",
				].join("\n"),
			}),
			/The name "labels" holds the plural word "labels"/,
		);
	});

	test("refuses a plural private field", () => {
		refuse(
			gate({
				"src/extra.ts": [
					"export class Box {",
					"\t#items: number[] = [];",
					"",
					"\tsize(): number {",
					"\t\treturn this.#items.length;",
					"\t}",
					"}",
					"",
				].join("\n"),
			}),
			/The name "#items" holds the plural word "items"/,
		);
	});

	test("accepts a singular word that ends with ss, us or is", () => {
		accept(
			gate({
				"src/extra.ts": [
					"export const glass = 1;",
					"export const bonus = 2;",
					"export const analysis = 3;",
					"export const series = 4;",
					"",
				].join("\n"),
			}),
		);
	});

	test("refuses a plural word after a character outside the basic plane", () => {
		refuse(
			gate({
				"src/extra.ts":
					'export interface Task {\n\t"\u{1F600}itemsList": string;\n}\n',
			}),
			/holds the plural word "items"/,
		);
	});
});

describe("parameter list", { concurrency: true }, () => {
	test("accepts one, two and three parameters that end with params", () => {
		accept(
			gate({
				"src/extra.ts": [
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
					"",
				].join("\n"),
			}),
		);
	});

	test("refuses four parameters", () => {
		refuse(
			gate({
				"src/extra.ts":
					"export const sum = (a: number, b: number, c: number, d: number): number =>\n\ta + b + c + d;\n",
			}),
			/A parameter list holds at most three parameters/,
		);
	});

	test("refuses a third parameter with another name", () => {
		refuse(
			gate({
				"src/extra.ts":
					"export const sum = (a: number, b: number, c: number): number =>\n\ta + b + c;\n",
			}),
			/The third parameter is named `params`/,
		);
	});

	test("refuses params before another parameter", () => {
		refuse(
			gate({
				"src/extra.ts": [
					sumParams,
					"export const sum = (params: SumParams, first: number): number =>",
					"\tfirst + params.extra;",
					"",
				].join("\n"),
			}),
			/The parameter `params` is the last parameter/,
		);
	});

	test("refuses params without a named Params type", () => {
		refuse(
			gate({
				"src/extra.ts":
					"export const sum = (params: number): number => params;\n",
			}),
			/The parameter `params` has a named type that ends with `Params`/,
		);
	});

	test("refuses a constructor with four parameters", () => {
		refuse(
			gate({
				"src/extra.ts": [
					"export class Box {",
					"\twidth: number;",
					"",
					"\tconstructor(a: number, b: number, c: number, d: number) {",
					"\t\tthis.width = a + b + c + d;",
					"\t}",
					"}",
					"",
				].join("\n"),
			}),
			/A parameter list holds at most three parameters/,
		);
	});

	test("accepts a library callback with three parameters", () => {
		accept(
			gate({
				"src/extra.ts": [
					"export const total = [1, 2].reduce(",
					"\t(sum, value, index) => sum + value + index,",
					"\t0,",
					");",
					"",
				].join("\n"),
			}),
		);
	});

	test("accepts a method of an object that a library call receives", () => {
		accept(
			gate({
				"src/extra.ts": [
					"export const guarded = new Proxy(",
					"\t{},",
					"\t{",
					"\t\tset(target, params, value, receiver): boolean {",
					"\t\t\treturn Reflect.set(target, params, value, receiver);",
					"\t\t},",
					"\t},",
					");",
					"",
				].join("\n"),
			}),
		);
	});

	const passedFunctionByCase = {
		"an arrow property of an object": [
			"export const guarded = new Proxy(",
			"\t{},",
			"\t{",
			"\t\tset: (target, params, value, receiver): boolean =>",
			"\t\t\tReflect.set(target, params, value, receiver),",
			"\t},",
			");",
		],
		"an element of an array": [
			"export const handlerList = Array.from([",
			"\t(a: number, b: number, c: number, d: number): number => a + b + c + d,",
			"]);",
		],
		"a method of an object that a callback returns": [
			"export const handlerList = [1].map(() => ({",
			"\tsum(a: number, b: number, c: number, d: number): number {",
			"\t\treturn a + b + c + d;",
			"\t},",
			"}));",
		],
		"a method of an object with satisfies": [
			"export const guarded = new Proxy({}, {",
			"\tset(target, params, value, receiver): boolean {",
			"\t\treturn Reflect.set(target, params, value, receiver);",
			"\t},",
			"} satisfies ProxyHandler<object>);",
		],
		"a method of an object with as": [
			"export const guarded = new Proxy({}, {",
			"\tset(target, params, value, receiver): boolean {",
			"\t\treturn Reflect.set(target, params, value, receiver);",
			"\t},",
			"} as ProxyHandler<object>);",
		],
		"a method of an object in a conditional": [
			"export const guarded = new Proxy(",
			"\t{},",
			"\tMath.random() > 0.5",
			"\t\t? {",
			"\t\t\t\tset(target, params, value, receiver): boolean {",
			"\t\t\t\t\treturn Reflect.set(target, params, value, receiver);",
			"\t\t\t\t},",
			"\t\t\t}",
			"\t\t: {},",
			");",
		],
	};

	for (const [name, lineList] of Object.entries(passedFunctionByCase)) {
		test(`accepts a function passed to a call as ${name}`, () => {
			accept(gate({ "src/extra.ts": [...lineList, ""].join("\n") }));
		});
	}

	test("refuses a method of an object that we define", () => {
		refuse(
			gate({
				"src/extra.ts": [
					"export const handler = {",
					"\tsum(a: number, b: number, c: number, d: number): number {",
					"\t\treturn a + b + c + d;",
					"\t},",
					"};",
					"",
				].join("\n"),
			}),
			/A parameter list holds at most three parameters/,
		);
	});

	test("refuses a function type with four parameters", () => {
		refuse(
			gate({
				"src/extra.ts":
					"export type Handler = (a: number, b: number, c: number, d: number) => void;\n",
			}),
			/A parameter list holds at most three parameters/,
		);
	});

	test("refuses params with a wrapped Params type", () => {
		refuse(
			gate({
				"src/extra.ts": [
					sumParams,
					"export const sum = (params: Partial<SumParams>): number =>",
					"\tparams.extra ?? 0;",
					"",
				].join("\n"),
			}),
			/The parameter `params` has a named type that ends with `Params`/,
		);
	});
});

describe("inline object type", { concurrency: true }, () => {
	test("refuses an inline object type of a parameter", () => {
		refuse(
			gate({
				"src/extra.ts":
					"export const width = (box: { width: number }): number => box.width;\n",
			}),
			/An inline object type is forbidden/,
		);
	});

	test("refuses a type alias of an object type", () => {
		refuse(
			gate({ "src/extra.ts": "export type Box = { width: number };\n" }),
			/An inline object type is forbidden/,
		);
	});

	test("accepts an interface with a name", () => {
		accept(
			gate({
				"src/extra.ts": [
					"export interface Box {",
					"\twidth: number;",
					"}",
					"",
					"export const width = (box: Box): number => box.width;",
					"",
				].join("\n"),
			}),
		);
	});

	test("accepts a mapped type", () => {
		accept(
			gate({
				"src/extra.ts":
					'export type Flag = { [Key in "on" | "off"]: boolean };\n',
			}),
		);
	});
});

describe("regular expression", { concurrency: true }, () => {
	const marker = "// allow-regex: the standard defines this pattern";
	const hasDigit =
		"export const hasDigit = (text: string): boolean => /[0-9]/.test(text);";

	test("refuses a regular expression literal", () => {
		refuse(
			gate({ "src/extra.ts": `${hasDigit}\n` }),
			/A regular expression is forbidden/,
		);
	});

	for (const construction of [
		'new RegExp("[0-9]")',
		'RegExp("[0-9]")',
		'new globalThis.RegExp("[0-9]")',
		'new globalThis["RegExp"]("[0-9]")',
		'new (RegExp)("[0-9]")',
		"RegExp",
	]) {
		test(`refuses ${construction}`, () => {
			refuse(
				gate({ "src/extra.ts": `export const digit = ${construction};\n` }),
				/A regular expression is forbidden/,
			);
		});
	}

	test("accepts a member named RegExp on an object that is not global", () => {
		accept(
			gate({
				"src/extra.ts": "export const extra = { RegExp: 1 }.RegExp;\n",
			}),
		);
	});

	test("accepts a regular expression under the marker comment", () => {
		accept(gate({ "src/extra.ts": `${marker}\n${hasDigit}\n` }));
	});

	test("refuses a marker comment without a reason", () => {
		refuse(
			gate({ "src/extra.ts": `// allow-regex:\n${hasDigit}\n` }),
			/A code comment is forbidden/,
		);
	});

	test("refuses a marker comment on a statement with no regular expression", () => {
		refuse(
			gate({ "src/extra.ts": `${marker}\nexport const extra = 1;\n` }),
			/The marker comment has no regular expression in its statement/,
		);
	});

	test("refuses a regular expression in the statement after the marked one", () => {
		refuse(
			gate({
				"src/extra.ts": [
					marker,
					hasDigit,
					"export const hasLetter = (text: string): boolean =>",
					"\t/[a-z]/.test(text);",
					"",
				].join("\n"),
			}),
			/A regular expression is forbidden/,
		);
	});

	test("refuses a marker above a function for a regular expression in its body", () => {
		refuse(
			gate({
				"src/extra.ts": [
					marker,
					"export const hasDigit = (text: string): boolean => {",
					"\treturn /[0-9]/.test(text);",
					"};",
					"",
				].join("\n"),
			}),
			/The marker comment has no regular expression in its statement/,
		);
	});

	test("accepts a regular expression in a test file", () => {
		accept(
			gate({
				"src/extra.test.ts": [
					'import assert from "node:assert/strict";',
					'import { test } from "node:test";',
					"",
					'test("extra", () => {',
					'\tassert.match("a1", /[0-9]/);',
					"});",
					"",
				].join("\n"),
			}),
		);
	});

	test("refuses the marker comment in a test file", () => {
		refuse(
			gate({
				"src/extra.test.ts": [
					'import assert from "node:assert/strict";',
					'import { test } from "node:test";',
					"",
					'test("extra", () => {',
					`\t${marker}`,
					'\tassert.match("a1", /[0-9]/);',
					"});",
					"",
				].join("\n"),
			}),
			/A code comment is forbidden/,
		);
	});
});

describe("commit", { concurrency: true }, () => {
	test("accepts a semantic message on a semantic branch", () => {
		accept(
			commit({
				branch: "feat/#1-init",
				message: "feat: add hat wobble",
				fileByPath: {},
			}),
		);
	});

	test("accepts a semantic message with a scope", () => {
		accept(
			commit({
				branch: "fix/#2-lease",
				message: "fix(server): refuse an expired lease",
				fileByPath: {},
			}),
		);
	});

	test("accepts a commit on main", () => {
		accept(
			commit({
				branch: "main",
				message: "docs: add the plan",
				fileByPath: {},
			}),
		);
	});

	test("refuses a message without a type", () => {
		refuse(
			commit({
				branch: "feat/#1-init",
				message: "add hat wobble",
				fileByPath: {},
			}),
			/does not follow "<type>\(<scope>\): <subject>"/,
		);
	});

	test("refuses a message with an unknown type", () => {
		refuse(
			commit({
				branch: "feat/#1-init",
				message: "feature: add hat wobble",
				fileByPath: {},
			}),
			/does not follow "<type>\(<scope>\): <subject>"/,
		);
	});

	test("refuses a line terminator inside the subject", () => {
		refuse(
			commit({
				branch: "feat/#1-init",
				message: "feat: add hat\rwobble",
				fileByPath: {},
			}),
			/does not follow "<type>\(<scope>\): <subject>"/,
		);
	});

	test("refuses a branch without an issue number", () => {
		refuse(
			commit({
				branch: "feat/init",
				message: "feat: add hat wobble",
				fileByPath: {},
			}),
			/does not follow "<type>\/#<issueNumber>-<alias>"/,
		);
	});

	test("refuses a branch without a type", () => {
		refuse(
			commit({
				branch: "skeleton",
				message: "feat: add hat wobble",
				fileByPath: {},
			}),
			/does not follow "<type>\/#<issueNumber>-<alias>"/,
		);
	});

	test("refuses a commit that adds a code comment", () => {
		refuse(
			commit({
				branch: "feat/#1-init",
				message: "feat: add hat wobble",
				fileByPath: { "src/extra.ts": "// note\nexport const extra = 1;\n" },
			}),
			/A code comment is forbidden/,
		);
	});
});
