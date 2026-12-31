import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { stringify } from "yaml";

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

const taskFile = (story: Story) => {
	const limit = input.task?.[story.name] ?? {};
	const { repository, llm } = input.bindings;
	const frontmatter = {
		version: 1,
		name: story.name,
		kind: "coding",
		labels: {},
		dependencies: story.dependencies,
		bindings: {
			repository: { name: repository, ref_target: null },
			llm: { name: llm },
		},
		limits_time: limit.limits_time ?? "60m",
		limits_retry: limit.limits_retry ?? 3,
		coding: { type: story.type },
		verification: Object.fromEntries(
			story.criterionList.map(({ key, command }) => [key, command]),
		),
	};
	return [
		"---",
		stringify(frontmatter, { lineWidth: 0 }).trimEnd(),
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

const writeTaskList = (folder: string) => {
	for (const kind of ["repository", "llm"] as const) {
		if (!input.bindings?.[kind]) refuse(`the input has no ${kind} binding`);
	}
	mkdirSync(folder, { recursive: true });
	if (readdirSync(folder).length > 0) refuse(`${folder} is not empty`);
	for (const story of storyList) {
		writeFileSync(join(folder, `${story.name}.md`), taskFile(story));
	}
	console.log(`${folder}: ${storyList.length} task files`);
};

const argumentList = process.argv.slice(2);
const [mode, planFile, inputFile, folder] = argumentList;
const countByMode: Record<string, number> = { "--project": 3, "--task": 4 };
if (argumentList.length !== countByMode[mode ?? ""]) {
	refuse(
		"use create.ts --project <plan file> <input file>, or create.ts --task <plan file> <input file> <folder>",
	);
}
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
if (mode === "--project") process.stdout.write(projectFile());
if (mode === "--task") writeTaskList(folder as string);
