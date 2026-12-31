import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, symlinkSync } from "node:fs";
import { join, resolve } from "node:path";
import { createBindable } from "./bind.ts";
import {
	homeEnvironment,
	locateConfig,
	writeConfig,
	writeText,
} from "./home.ts";

const root = resolve(import.meta.dirname, "..", "..");

const createScript = ".agents/skills/kanthord/scripts/create.ts";

const copiedList = [
	"package.json",
	createScript,
	".agents/skills/kanthord/scripts/store.ts",
	".agents/skills/planning-story/scripts/contracts.ts",
	".agents/skills/planning-story/scripts/size.ts",
];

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

const scriptInput = {
	name: scriptProject,
	bindings: { repository: "api", llm: "sol" },
	task: { "csv-command": { limits_time: "2h" } },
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
		execFileSync("git", argumentList, { cwd: repository, env: environment });
	}
	symlinkSync(
		join(root, "node_modules"),
		join(repository, "node_modules"),
		"dir",
	);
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

export const runCreate = (folder: string, optionList: string[] = []) =>
	spawnSync(
		process.execPath,
		[
			join(folder, "script", createScript),
			...optionList,
			join(folder, "plan.md"),
			join(folder, "input.json"),
		],
		{ cwd: folder, env: homeEnvironment(folder), encoding: "utf8" },
	);
