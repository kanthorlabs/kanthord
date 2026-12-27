import { spawnSync } from "node:child_process";
import { randomUUIDv7 } from "node:crypto";
import {
	existsSync,
	mkdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { projectList, store, taskList, writeJson } from "./store.ts";

type TaskInput = { limits_time?: string; limits_retry?: number };
type Input = {
	name: string;
	bindings: { repository: string; llm: string };
	task?: Record<string, TaskInput>;
};
type Criterion = { key: string; text: string; command: string };
type Story = {
	name: string;
	title: string;
	type: string;
	dependencies: string[];
	requirement: string;
	criterionList: Criterion[];
};
type RepositoryBinding = {
	repository: string;
	ref_base: string;
	setup: string[];
	regression: Record<string, string>;
};

const repositoryBindingByName: Record<string, RepositoryBinding> = {
	kanthord: {
		repository: "kanthorlabs/kanthord",
		ref_base: "main",
		setup: ["pnpm install --frozen-lockfile"],
		regression: { check: "node --run check" },
	},
};
const llmBindingByName: Record<string, { model: string }> = {
	sonnet: { model: "anthropic/claude-sonnet-5-6:high" },
};
const typeList = ["feat", "fix", "docs", "style", "refactor", "test", "chore"];
const key = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const refuse = (reason: string): never => {
	console.error(`Refused: ${reason}`);
	process.exit(2);
};

const sectionMap = (text: string, mark: string) =>
	new Map(
		`\n${text}`
			.split(`\n${mark} `)
			.slice(1)
			.map((part): [string, string] => {
				const end = `${part}\n`.indexOf("\n");
				return [part.slice(0, end).trim(), part.slice(end + 1).trim()];
			}),
	);

const property = (head: string, name: string, story: string) =>
	new RegExp(`^- ${name}: (.*)$`, "m").exec(head)?.[1] ??
	refuse(`story ${story} has no ${name}`);

const readCriterion = (line: string, story: string): Criterion => {
	const [, name, text, command] =
		/^- \*\*([^*]+)\*\*: (.+) → `([^`]+)`$/.exec(line) ??
		refuse(`story ${story} has a Criterion that is not readable: ${line}`);
	return { key: name ?? "", text: text ?? "", command: command ?? "" };
};

const readStory = (name: string, text: string, ending: string): Story => {
	const partMap = sectionMap(text, "####");
	const head = text.split("\n#### ")[0] ?? "";
	const requirement =
		partMap.get("Requirement") ?? refuse(`story ${name} has no Requirement`);
	const criterion =
		partMap.get("Criterion") ?? refuse(`story ${name} has no Criterion`);
	if (partMap.size !== 2) refuse(`story ${name} has an unknown part`);
	const dependencies =
		/^\[(.*)\]$/.exec(property(head, "dependencies", name))?.[1] ??
		refuse(`story ${name} has dependencies that are not a list`);
	property(head, "goal", name);
	return {
		name,
		title: property(head, "title", name).trim(),
		type: property(head, "type", name),
		dependencies: dependencies
			.split(",")
			.map((dependency) => dependency.trim())
			.filter((dependency) => dependency !== ""),
		requirement: `${requirement}\n\n${ending}`,
		criterionList: criterion
			.split("\n")
			.filter((line) => line.trim() !== "")
			.map((line) => readCriterion(line, name)),
	};
};

const checkStory = (story: Story, earlier: string[]) => {
	const { name } = story;
	if (!key.test(name)) refuse(`story ${name} is not a key`);
	if (earlier.includes(name)) refuse(`story ${name} exists twice`);
	if (!typeList.includes(story.type)) refuse(`story ${name}: ${story.type}`);
	if (story.title === "") refuse(`story ${name} has an empty title`);
	if (story.criterionList.length === 0) refuse(`story ${name}: no Criterion`);
	for (const dependency of story.dependencies) {
		if (earlier.includes(dependency)) continue;
		refuse(`story ${name}: ${dependency} is not an earlier story`);
	}
	const keyList = story.criterionList.map((criterion) => criterion.key);
	for (const criterion of keyList) {
		if (!key.test(criterion)) refuse(`story ${name}: ${criterion} is no key`);
	}
	if (new Set(keyList).size !== keyList.length) {
		refuse(`story ${name} has a Criterion key twice`);
	}
};

const taskRecord = (story: Story, id: string, projectId: string) => {
	const taskInput = input.task?.[story.name] ?? {};
	return [
		"---",
		"version: 1",
		`id: ${id}`,
		`project_id: ${projectId}`,
		`name: ${story.name}`,
		"kind: coding",
		"labels: {}",
		`dependencies: [${story.dependencies.join(", ")}]`,
		"bindings:",
		"  repository:",
		`    name: ${input.bindings.repository}`,
		`    ref_target: ${repositoryBinding.ref_base}`,
		"  llm:",
		`    name: ${input.bindings.llm}`,
		`limits_time: ${taskInput.limits_time ?? "60m"}`,
		`limits_retry: ${taskInput.limits_retry ?? 3}`,
		"coding:",
		`  type: ${story.type}`,
		"verification:",
		...story.criterionList.map(
			(criterion) => `  ${criterion.key}: ${JSON.stringify(criterion.command)}`,
		),
		"---",
		"",
		`# ${story.title}`,
		"",
		"## Requirement",
		"",
		story.requirement,
		"",
		"## Criterion",
		"",
		...story.criterionList.map(
			(criterion) => `- **${criterion.key}**: ${criterion.text}`,
		),
		"",
	].join("\n");
};

const removeProject = (
	old: ReturnType<typeof projectList>[number] | undefined,
) => {
	if (!old) return;
	const { name } = old.record;
	if (!replace) refuse(`project ${name} exists. Use --replace.`);
	if (old.state.status !== "stopped") refuse(`project ${name} is started`);
	for (const task of taskList(old.path)) {
		const { status, execution_id } = task.state;
		if (status === "pending" && execution_id === null) continue;
		refuse(`task ${task.record.name} is ${status} or has an execution`);
	}
	rmSync(old.path, { recursive: true });
};

const argumentList = process.argv.slice(2);
const replace = argumentList.includes("--replace");
const add = argumentList.includes("--add");
const [planFile, inputFile] = argumentList.filter(
	(a) => a !== "--replace" && a !== "--add",
);
const optionCount = Number(replace) + Number(add);
if (!planFile || !inputFile || argumentList.length > 2 + optionCount) {
	refuse("use create.ts <plan file> <input file> [--replace | --add]");
}
if (replace && add) refuse("--replace and --add exclude each other");
const contractCheck = spawnSync(
	process.execPath,
	[
		join(import.meta.dirname, "../../planning-story/scripts/contracts.ts"),
		"check",
	],
	{ encoding: "utf8" },
);
if (contractCheck.status !== 0) {
	refuse(
		`a contract is not settled.\n${contractCheck.stdout}${contractCheck.stderr}`,
	);
}
const plan = readFileSync(planFile as string, "utf8");
const input: Input = JSON.parse(readFileSync(inputFile as string, "utf8"));

const title = /^# (.+)$/m.exec(plan)?.[1] ?? refuse("the plan has no title");
const planMap = sectionMap(plan, "##");
const objective = planMap.get("Objective") ?? refuse("no Objective");
const keyResults = planMap.get("Key Results") ?? refuse("no Key Results");
const stories = planMap.get("Stories") ?? refuse("no Stories");
const ending =
	/Every story ends with: "(.+)"$/m.exec(stories)?.[1] ??
	refuse("the plan does not say how every story ends");

const storyList = [...sectionMap(stories, "###")].map(([name, text]) =>
	readStory(name, text, ending),
);
if (storyList.length === 0) refuse("the plan has no story");
storyList.forEach((story, index) => {
	const earlier = storyList.slice(0, index).map(({ name }) => name);
	checkStory(story, earlier);
});
for (const name of Object.keys(input.task ?? {})) {
	if (storyList.some((story) => story.name === name)) continue;
	refuse(`the input has limits for ${name}, which is not a story`);
}

if (!key.test(input.name)) refuse(`project name ${input.name} is not a key`);
const repositoryBinding =
	repositoryBindingByName[input.bindings.repository] ??
	refuse(`no repository binding ${input.bindings.repository}`);
const llmBinding =
	llmBindingByName[input.bindings.llm] ??
	refuse(`no llm binding ${input.bindings.llm}`);
const repositoryRecord = join(
	store,
	"repository",
	repositoryBinding.repository,
	"record.md",
);
if (!existsSync(repositoryRecord)) refuse(`${repositoryRecord} does not exist`);

const old = projectList().find(({ record }) => record.name === input.name);
if (add && !old) refuse(`project ${input.name} does not exist`);
if (!add) removeProject(old);
const now = Date.now();
const projectId: string = add ? old?.record.id : `project_${randomUUIDv7()}`;
const projectPath = join(store, "project", projectId);
const keptList = add
	? taskList(projectPath).map(({ record }): string => record.name)
	: [];
mkdirSync(join(projectPath, "task"), { recursive: true });
if (!add) writeProject();
const newList = storyList.filter(({ name }) => !keptList.includes(name));
for (const story of newList) {
	const id = `task_${randomUUIDv7()}`;
	const taskPath = join(projectPath, "task", id);
	mkdirSync(join(taskPath, "execution"), { recursive: true });
	writeFileSync(join(taskPath, "record.md"), taskRecord(story, id, projectId));
	writeJson(join(taskPath, "state.json"), {
		status: "pending",
		worker_id: null,
		execution_id: null,
		used_time: 0,
		used_retry: 0,
		available_at: now,
		updated_at: now,
	});
}
console.log(
	`${projectPath}: ${input.name} with ${newList.length} new tasks, ${storyList.length - newList.length} kept`,
);

function writeProject() {
	writeFileSync(
		join(projectPath, "record.md"),
		[
			"---",
			"version: 1",
			`id: ${projectId}`,
			`name: ${input.name}`,
			"---",
			"",
			`# ${title}`,
			"",
			"## Objective",
			"",
			objective,
			"",
			"## Key Results",
			"",
			keyResults,
			"",
		].join("\n"),
	);
	writeJson(join(projectPath, "state.json"), {
		status: "stopped",
		bindings: {
			repository: [{ name: input.bindings.repository, ...repositoryBinding }],
			llm: [{ name: input.bindings.llm, ...llmBinding }],
		},
		updated_at: now,
	});
}
