import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, readdirSync, symlinkSync } from "node:fs";
import { join, resolve } from "node:path";
import { createBindable } from "./bind.ts";
import {
	homeEnvironment,
	locateConfig,
	writeConfig,
	writeText,
} from "./home.ts";
import { childLimit } from "./limit.ts";
import { createProject } from "./project.ts";
import { runTask } from "./task.ts";

const root = resolve(import.meta.dirname, "..", "..");

const createScript = ".agents/skills/kanthord/scripts/create.ts";

const checkScript = ".agents/skills/kanthord/scripts/check.ts";

const copiedList = [
	"package.json",
	createScript,
	checkScript,
	".agents/skills/planning-story/scripts/contracts.ts",
	".agents/skills/planning-story/scripts/size.ts",
];

const linkedList = ["node_modules", "src"];

export const scriptProject = "report-export";

export const planText = `# Report export

## Objective

A user can export a report without help.

## Key Results

- An export ends in less than 1 minute.
- Every export has the \`csv\` format.

## Supportive goals

| Key | Goal |
|---|---|
| \`export\` | A report leaves the program |

## Stories

Every story ends with: "Follow \`AGENTS.md\`."

### csv-writer

- title: write a report as CSV
- goal: \`export\`
- type: feat
- dependencies: []

#### Requirement

**Build:** a writer.

#### Criterion

- **written**: The writer writes a file. → \`node --test e2e/writer.test.ts\`

### csv-command

- title: export a report with a command
- goal: \`export\`
- type: feat
- dependencies: [csv-writer]

#### Requirement

**Build:** a command.

#### Criterion

- **exported**: The command prints the file. → \`node --test e2e/command.test.ts\`
`;

export const scriptInput = {
	name: scriptProject,
	bindings: { repository: "api", llm: "sol" },
	task: { "csv-command": { limits_time: "2h", limits_retry: 1 } },
};

const createScriptRepository = (folder: string) => {
	const environment = {
		...homeEnvironment(folder),
		GIT_AUTHOR_NAME: "Test",
		GIT_AUTHOR_EMAIL: "test@example.com",
		GIT_COMMITTER_NAME: "Test",
		GIT_COMMITTER_EMAIL: "test@example.com",
	};
	const repository = join(folder, "script");
	for (const path of copiedList) {
		cpSync(join(root, path), join(repository, path));
	}
	writeText(join(repository, ".agents", "plan", "README.md"), "# Plan\n");
	const argumentListList = [
		["init", "--quiet"],
		["add", ".agents", "package.json"],
		["commit", "--quiet", "-m", "first"],
		["update-ref", "refs/remotes/origin/main", "HEAD"],
	];
	for (const argumentList of argumentListList) {
		execFileSync("git", argumentList, {
			cwd: repository,
			env: environment,
			timeout: childLimit,
		});
	}
	for (const name of linkedList) {
		symlinkSync(join(root, name), join(repository, name), "dir");
	}
};

export const createScriptHome = () => {
	const home = createBindable();
	const config = { version: 1, worker: { name: "test" } };
	writeConfig(locateConfig(home.path), config);
	createScriptRepository(home.path);
	writeText(join(home.path, "plan.md"), planText);
	writeText(join(home.path, "input.json"), JSON.stringify(scriptInput));
	return home;
};

const runScript = (folder: string, argumentList: string[]) =>
	spawnSync(process.execPath, argumentList, {
		cwd: folder,
		env: { ...homeEnvironment(folder), TMPDIR: folder },
		encoding: "utf8",
		timeout: childLimit,
	});

const listScriptArgument = (folder: string, script: string) => ({
	script: join(folder, "script", script),
	fileList: [join(folder, "plan.md"), join(folder, "input.json")],
});

export const runCreate = (folder: string, optionList: string[] = []) => {
	const { script, fileList } = listScriptArgument(folder, createScript);
	return runScript(folder, [script, ...optionList, ...fileList]);
};

export const runWriteTask = (folder: string, target: string) => {
	const { script, fileList } = listScriptArgument(folder, createScript);
	return runScript(folder, [script, "--task", ...fileList, target]);
};

export const runCheck = (folder: string) => {
	const { script, fileList } = listScriptArgument(folder, checkScript);
	return runScript(folder, [script, ...fileList]);
};

export const addScriptProject = (folder: string) => {
	const file = join(folder, "report-export.md");
	writeText(file, runCreate(folder, ["--project"]).stdout);
	const created = createProject(folder, file);
	assert.equal(created.status, 0, created.stderr);
};

export const createFromFolder = (folder: string, target: string) => {
	const fileList = readdirSync(join(folder, target))
		.sort()
		.map((name) => join(folder, target, name));
	return runTask(folder, ["create", ...fileList, "--project", scriptProject]);
};
