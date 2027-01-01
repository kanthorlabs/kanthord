import assert from "node:assert/strict";
import { cp, readdir, symlink } from "node:fs/promises";
import { join, resolve } from "node:path";
import { z } from "zod";
import { createBindable } from "./bind.ts";
import {
	homeEnvironment,
	locateConfig,
	writeConfig,
	writeText,
} from "./home.ts";
import { runProgram } from "./process/run.ts";
import { createProject } from "./project.ts";
import { textListSchema, textSchema } from "./schema.ts";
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

const createScriptRepository = async (folder: string) => {
	const environment = {
		...homeEnvironment(folder),
		GIT_AUTHOR_NAME: "Test",
		GIT_AUTHOR_EMAIL: "test@example.com",
		GIT_COMMITTER_NAME: "Test",
		GIT_COMMITTER_EMAIL: "test@example.com",
	};
	const repository = join(folder, "script");
	for (const path of copiedList) {
		await cp(join(root, path), join(repository, path));
	}
	await writeText(join(repository, ".agents", "plan", "README.md"), "# Plan\n");
	const argumentListList = [
		["init", "--quiet"],
		["add", ".agents", "package.json"],
		["commit", "--quiet", "-m", "first"],
		["update-ref", "refs/remotes/origin/main", "HEAD"],
	];
	for (const argumentList of argumentListList) {
		const result = await runProgram("git", argumentList, {
			cwd: repository,
			environment,
		});
		assert.equal(result.status, 0, result.stderr);
	}
	for (const name of linkedList) {
		await symlink(join(root, name), join(repository, name), "dir");
	}
};

export const createScriptHome = async () => {
	const home = await createBindable();
	const config = { version: 1, worker: { name: "test" } };
	await writeConfig(locateConfig(home.path), config);
	await createScriptRepository(home.path);
	await writeText(join(home.path, "plan.md"), planText);
	await writeText(join(home.path, "input.json"), JSON.stringify(scriptInput));
	return home;
};

const runScript = (folder: string, argumentList: string[]) =>
	runProgram(process.execPath, argumentList, {
		cwd: folder,
		environment: { ...homeEnvironment(folder), TMPDIR: folder },
	});

const listScriptArgument = (folder: string, script: string) => ({
	script: join(folder, "script", script),
	fileList: [join(folder, "plan.md"), join(folder, "input.json")],
});

export const runCreate = (folder: string, optionList: string[] = []) => {
	const checkedFolder = z.parse(textSchema, folder);
	const checkedOptionList = z.parse(textListSchema, optionList);
	const { script, fileList } = listScriptArgument(checkedFolder, createScript);
	return runScript(checkedFolder, [script, ...checkedOptionList, ...fileList]);
};

export const runWriteTask = (folder: string, target: string) => {
	const checkedFolder = z.parse(textSchema, folder);
	const checkedTarget = z.parse(textSchema, target);
	const { script, fileList } = listScriptArgument(checkedFolder, createScript);
	return runScript(checkedFolder, [
		script,
		"--task",
		...fileList,
		checkedTarget,
	]);
};

export const runCheck = (folder: string) => {
	const checkedFolder = z.parse(textSchema, folder);
	const { script, fileList } = listScriptArgument(checkedFolder, checkScript);
	return runScript(checkedFolder, [script, ...fileList]);
};

export const addScriptProject = async (folder: string) => {
	const checkedFolder = z.parse(textSchema, folder);
	const file = join(checkedFolder, "report-export.md");
	const rendered = await runCreate(checkedFolder, ["--project"]);
	await writeText(file, rendered.stdout);
	const created = await createProject(checkedFolder, file);
	assert.equal(created.status, 0, created.stderr);
};

export const createFromFolder = async (folder: string, target: string) => {
	const checkedFolder = z.parse(textSchema, folder);
	const checkedTarget = z.parse(textSchema, target);
	const entryList = await readdir(join(checkedFolder, checkedTarget));
	const fileList = entryList
		.sort()
		.map((name) => join(checkedFolder, checkedTarget, name));
	return runTask(checkedFolder, [
		"create",
		...fileList,
		"--project",
		scriptProject,
	]);
};
