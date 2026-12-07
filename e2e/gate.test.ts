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

const repository = resolve(import.meta.dirname, "..");
const gateFiles = [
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

type Files = Record<string, string>;
type Run = { status: number | null; output: string };

const { NODE_TEST_CONTEXT: _, ...environment } = process.env;

const run = (directory: string, command: string, args: string[]): Run => {
	const result = spawnSync(command, args, {
		cwd: directory,
		encoding: "utf8",
		env: environment,
	});
	return { status: result.status, output: `${result.stdout}${result.stderr}` };
};

const withProject = (files: Files, use: (directory: string) => void): void => {
	const directory = mkdtempSync(join(tmpdir(), "kanthord-gate-"));
	try {
		for (const file of gateFiles) {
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
			...files,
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

const gate = (files: Files): Run => {
	let result: Run = { status: null, output: "" };
	withProject(files, (directory) => {
		result = run(directory, "pnpm", ["run", "check"]);
	});
	return result;
};

const commit = (branch: string, message: string, files: Files): Run => {
	let result: Run = { status: null, output: "" };
	withProject(files, (directory) => {
		const git = (...args: string[]): Run => run(directory, "git", args);
		git("init", "--quiet", "--initial-branch", branch);
		git("config", "user.name", "gate");
		git("config", "user.email", "gate@kanthord.test");
		run(directory, "pnpm", ["exec", "husky"]);
		writeFileSync(join(directory, ".gitignore"), "node_modules\n");
		git("add", "--all");
		result = git("commit", "--message", message);
	});
	return result;
};

const refuses = (result: Run, reason: RegExp): void => {
	assert.notEqual(result.status, 0, result.output);
	assert.match(result.output, reason);
};

const accepts = (result: Run): void => {
	assert.equal(result.status, 0, result.output);
};

describe("gate", { concurrency: true }, () => {
	test("accepts a clean project and runs its tests", () => {
		const result = gate({});
		accepts(result);
		assert.match(result.output, /pass 1/);
	});

	test("refuses a line comment", () => {
		refuses(
			gate({ "src/extra.ts": "// note\nexport const extra = 1;\n" }),
			/A code comment is forbidden/,
		);
	});

	test("refuses a block comment", () => {
		refuses(
			gate({ "src/extra.ts": "export const extra = 1; /* note */\n" }),
			/A code comment is forbidden/,
		);
	});

	test("refuses a doc comment", () => {
		refuses(
			gate({ "src/extra.ts": "/** note */\nexport const extra = 1;\n" }),
			/A code comment is forbidden/,
		);
	});

	test("refuses a comment at the end of a file", () => {
		refuses(
			gate({ "src/extra.ts": "export const extra = 1;\n// note\n" }),
			/A code comment is forbidden/,
		);
	});

	test("refuses a linter suppression comment", () => {
		refuses(
			gate({
				"src/extra.ts": `// ${suppression} lint/plugin: silence\n// note\nexport const extra = 1;\n`,
			}),
			/a suppression comment is forbidden/,
		);
	});

	for (const directive of ["@ts-expect-error", "@ts-ignore", "@ts-nocheck"]) {
		test(`refuses a ${directive} comment`, () => {
			refuses(
				gate({
					"src/extra.ts": `// ${directive}\nexport const extra: number = "one";\n`,
				}),
				/A code comment is forbidden/,
			);
		});
	}

	test("accepts comment-like text that is not a comment", () => {
		accepts(
			gate({
				"src/extra.ts": [
					"#!/usr/bin/env node",
					'export const line = "// text";',
					"export const block = `/* text */ $".concat("{line}`;"),
					"export const pattern = /\\/\\/text/;",
					"",
				].join("\n"),
			}),
		);
	});

	test("refuses a badly formatted file", () => {
		refuses(
			gate({ "src/extra.ts": "export const extra   =   1\n" }),
			/Formatter would have printed/,
		);
	});

	test("refuses a lint error", () => {
		refuses(
			gate({
				"src/extra.ts": "export const extra = (): void => {\n\tdebugger;\n};\n",
			}),
			/noDebugger/,
		);
	});

	test("refuses a type error", () => {
		refuses(
			gate({ "src/extra.ts": 'export const extra: number = "one";\n' }),
			/error TS2322/,
		);
	});

	test("refuses a failing test", () => {
		refuses(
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

describe("commit", { concurrency: true }, () => {
	test("accepts a semantic message on a semantic branch", () => {
		accepts(commit("feat/#1-init", "feat: add hat wobble", {}));
	});

	test("accepts a semantic message with a scope", () => {
		accepts(commit("fix/#2-lease", "fix(server): refuse an expired lease", {}));
	});

	test("accepts a commit on main", () => {
		accepts(commit("main", "docs: add the plan", {}));
	});

	test("refuses a message without a type", () => {
		refuses(
			commit("feat/#1-init", "add hat wobble", {}),
			/does not follow "<type>\(<scope>\): <subject>"/,
		);
	});

	test("refuses a message with an unknown type", () => {
		refuses(
			commit("feat/#1-init", "feature: add hat wobble", {}),
			/does not follow "<type>\(<scope>\): <subject>"/,
		);
	});

	test("refuses a branch without an issue number", () => {
		refuses(
			commit("feat/init", "feat: add hat wobble", {}),
			/does not follow "<type>\/#<issueNumber>-<alias>"/,
		);
	});

	test("refuses a branch without a type", () => {
		refuses(
			commit("skeleton", "feat: add hat wobble", {}),
			/does not follow "<type>\/#<issueNumber>-<alias>"/,
		);
	});

	test("refuses a commit that adds a code comment", () => {
		refuses(
			commit("feat/#1-init", "feat: add hat wobble", {
				"src/extra.ts": "// note\nexport const extra = 1;\n",
			}),
			/A code comment is forbidden/,
		);
	});
});
