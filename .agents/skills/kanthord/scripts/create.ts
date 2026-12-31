import { spawnSync } from "node:child_process";
import { randomUUIDv7 } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { stringify } from "yaml";
import { projectList, taskList, writeJson } from "./store.ts";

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
type Bindings = {
	repository: { name: string; ref_base: string }[];
	llm: { name: string }[];
};
type Row = ReturnType<typeof taskList>[number];

const typeList = ["feat", "fix", "docs", "style", "refactor", "test", "chore"];
const key = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const optionList = ["--project", "--replace", "--add"];
const command = "node src/command.ts";
const bindingForm = {
	repository: "<org>/<name> --ref-base <branch>",
	llm: "<provider>/<model>:<thinking>",
};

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

const scalar = (text: string) => stringify(text).trimEnd();

type TaskParams = { id: string; projectId: string; refTarget: string };

const taskRecord = (story: Story, params: TaskParams) => {
	const { id, projectId, refTarget } = params;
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
		`    name: ${scalar(input.bindings.repository)}`,
		`    ref_target: ${scalar(refTarget)}`,
		"  llm:",
		`    name: ${scalar(input.bindings.llm)}`,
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

const projectFile = () =>
	[
		"---",
		stringify({ version: 1, name: input.name }).trimEnd(),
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
	].join("\n");

const findProject = () =>
	projectList().find(({ record }) => record.name === input.name) ??
	refuse(
		`project ${input.name} does not exist. Write its file with create.ts --project, and run: ${command} project create <file>`,
	);

const findBinding = <Kind extends keyof Bindings>(
	bindings: Bindings,
	kind: Kind,
): Bindings[Kind][number] => {
	const name = input.bindings[kind];
	return (
		bindings[kind].find((binding) => binding.name === name) ??
		refuse(
			`project ${input.name} has no ${kind} binding ${name}. Run: ${command} project bind ${input.name} ${kind} ${name} ${bindingForm[kind]}`,
		)
	);
};

const removeTaskList = (status: string, oldList: Row[]) => {
	if (status !== "stopped") refuse(`project ${input.name} is started`);
	for (const task of oldList) {
		const { status, execution_id } = task.state;
		if (status === "pending" && execution_id === null) continue;
		refuse(`task ${task.record.name} is ${status} or has an execution`);
	}
	for (const task of oldList) rmSync(task.path, { recursive: true });
};

const writeTaskList = () => {
	const project = findProject();
	const { bindings, status } = project.state;
	const { ref_base: refTarget } = findBinding(bindings, "repository");
	findBinding(bindings, "llm");
	const oldList = taskList(project.path);
	if (!add && !replace && oldList.length > 0) {
		refuse(`project ${input.name} has a task. Use --add or --replace.`);
	}
	if (replace) removeTaskList(status, oldList);
	const keptList = add ? oldList.map(({ record }): string => record.name) : [];
	const newList = storyList.filter(({ name }) => !keptList.includes(name));
	const projectId: string = project.record.id;
	const now = Date.now();
	for (const story of newList) {
		const id = `task_${randomUUIDv7()}`;
		const taskPath = join(project.path, "task", id);
		mkdirSync(join(taskPath, "execution"), { recursive: true });
		writeFileSync(
			join(taskPath, "record.md"),
			taskRecord(story, { id, projectId, refTarget }),
		);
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
		`${project.path}: ${input.name} with ${newList.length} new tasks, ${storyList.length - newList.length} kept`,
	);
};

const argumentList = process.argv.slice(2);
const print = argumentList.includes("--project");
const replace = argumentList.includes("--replace");
const add = argumentList.includes("--add");
const [planFile, inputFile] = argumentList.filter(
	(argument) => !optionList.includes(argument),
);
const optionCount = Number(print) + Number(replace) + Number(add);
if (!planFile || !inputFile || argumentList.length > 2 + optionCount) {
	refuse(
		"use create.ts --project <plan file> <input file>, or create.ts <plan file> <input file> [--replace | --add]",
	);
}
if (optionCount > 1)
	refuse("--project, --replace and --add exclude each other");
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
const sizeCheck = spawnSync(
	process.execPath,
	[
		join(import.meta.dirname, "../../planning-story/scripts/size.ts"),
		planFile as string,
	],
	{ encoding: "utf8" },
);
if (sizeCheck.status !== 0) {
	refuse(`a story is too large.\n${sizeCheck.stdout}${sizeCheck.stderr}`);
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
if (print) process.stdout.write(projectFile());
if (!print) writeTaskList();
