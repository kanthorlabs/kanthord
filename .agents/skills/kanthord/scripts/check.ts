import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

type Value = Record<string, unknown>;
type Test = (found: unknown) => string | null;
type Row = { record: Value; state: Value };
type Chunk = { name: string; goal: string; first: number; lineList: string[] };
type Body = { title: string; requirement: string[]; criterion: string[] };

const repositoryBindingByName: Record<string, Value> = {
	kanthord: {
		repository: "kanthorlabs/kanthord",
		ref_base: "main",
		setup: ["pnpm install --frozen-lockfile"],
		regression: { check: "node --run check" },
	},
};
const llmBindingByName: Record<string, Value> = {
	sonnet: { model: "anthropic/claude-sonnet-5-6:high" },
};
const typeList = ["feat", "fix", "docs", "style", "refactor", "test", "chore"];
const defaultLimit = { limits_time: "60m", limits_retry: 3 };
const commandFile = join(import.meta.dirname, "../../../../src/command.ts");

const [planFile, inputFile] = process.argv.slice(2);
if (!planFile || !inputFile || process.argv.length > 4) {
	console.error("Refused: use check.ts <plan file> <input file>");
	process.exit(2);
}

const differenceList: string[] = [];
const report = (place: string, text: string) => {
	differenceList.push(`${place}: ${text}`);
};
const show = (value: unknown) => {
	const text = JSON.stringify(value) ?? "nothing";
	return text.length > 160 ? `${text.slice(0, 160)}…` : text;
};
const isMap = (value: unknown): value is Value =>
	typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string =>
	typeof value === "string" && value.trim() !== "";
const isKey = (value: unknown) =>
	isText(value) && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value);
const textList = (value: unknown) =>
	Array.isArray(value) ? value.filter((item) => typeof item === "string") : [];
const textMap = (value: unknown) =>
	Object.entries(isMap(value) ? value : {}).filter(
		(entry): entry is [string, string] => typeof entry[1] === "string",
	);

const sameKind = (expected: unknown, found: unknown) => {
	if (Array.isArray(expected)) {
		return Array.isArray(found) && found.length === expected.length;
	}
	return isMap(expected) ? isMap(found) : expected === found;
};

const differ = (place: string, expected: unknown, found: unknown) => {
	if (found === undefined) {
		report(place, "is missing");
		return;
	}
	if (typeof expected === "function") {
		const problem = (expected as Test)(found);
		if (problem !== null) report(place, `${problem}, found ${show(found)}`);
		return;
	}
	if (!sameKind(expected, found)) {
		report(place, `expected ${show(expected)}, found ${show(found)}`);
		return;
	}
	if (Array.isArray(expected) && Array.isArray(found)) {
		expected.forEach((item, index) => {
			differ(`${place}[${index}]`, item, found[index]);
		});
		return;
	}
	if (!isMap(expected) || !isMap(found)) return;
	for (const [name, value] of Object.entries(expected)) {
		differ(`${place}.${name}`, value, found[name]);
	}
	for (const name of Object.keys(found)) {
		if (name in expected) continue;
		report(`${place}.${name}`, "is not a property of the format");
	}
};

const isId =
	(kind: string): Test =>
	(found) => {
		const uuid =
			/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
		const good =
			typeof found === "string" &&
			found.startsWith(`${kind}_`) &&
			uuid.test(found.slice(kind.length + 1));
		return good ? null : `expected ${kind}_<uuidv7>`;
	};
const isTime: Test = (found) =>
	Number.isInteger(found) && Number(found) > 0 && Number(found) <= Date.now()
		? null
		: "expected a time that has passed, in milliseconds";
const isKeyList: Test = (found) =>
	Array.isArray(found) && found.every(isKey) ? null : "expected a list of keys";
const isProjectStatus: Test = (found) =>
	found === "stopped" || found === "started"
		? null
		: "expected stopped or started";
const isFresh = (task: Row) => task.state.execution_id === null;
const isUnclaimed: Test = (found) =>
	found === "pending" || found === "available"
		? null
		: "expected pending or available";
const isType: Test = (found) =>
	typeList.includes(String(found)) ? null : `expected one of ${typeList}`;
const isCommandMap: Test = (found) => {
	const entryList = Object.entries(isMap(found) ? found : {});
	const good = entryList.every(
		([name, command]) =>
			isKey(name) && isText(command) && !command.includes("\n"),
	);
	return good && entryList.length > 0
		? null
		: "expected one or more keys, each with a command of one line";
};

const kanthord = (argumentList: string[]) => {
	const ran = spawnSync(
		process.execPath,
		[commandFile, ...argumentList, "--json"],
		{ encoding: "utf8", maxBuffer: 2 ** 30 },
	);
	const command = `\`${argumentList.join(" ")}\``;
	if (ran.status !== 0) {
		return { value: null, failure: `${command} failed: ${ran.stderr.trim()}` };
	}
	const value: Value = JSON.parse(ran.stdout);
	return { value, failure: "" };
};

const documentText = (title: unknown, partList: [string, string][]): string => {
	const sectionList = partList.map(
		([heading, text]) => `\n\n## ${heading}\n\n${text}`,
	);
	return `# ${title}${sectionList.join("")}`;
};

const projectRow = (found: Value): Row => {
	const { title, objective, key_results, state, tasks, ...record } = found;
	const resultList = textList(key_results).map((text) => `- ${text}`);
	const body = documentText(title, [
		["Objective", String(objective)],
		["Key Results", resultList.join("\n")],
	]);
	return { record: { ...record, body }, state: isMap(state) ? state : {} };
};

const taskRow = (found: Value): Row => {
	const { title, requirement, criterion, state, waiting, ...record } = found;
	const itemList = textMap(criterion).map(
		([name, text]) => `- **${name}**: ${text}`,
	);
	const body = documentText(title, [
		["Requirement", String(requirement)],
		["Criterion", itemList.join("\n")],
	]);
	return { record: { ...record, body }, state: isMap(state) ? state : {} };
};

const trimBlank = (lineList: string[]) => {
	const first = lineList.findIndex((line) => line.trim() !== "");
	const last = lineList.findLastIndex((line) => line.trim() !== "");
	return first < 0 ? [] : lineList.slice(first, last + 1);
};

const around = (line: string | undefined, at: number) => {
	if (line === undefined) return "no line";
	const first = Math.max(at - 30, 0);
	const part = line.slice(first, at + 50);
	return show(
		`${first > 0 ? "…" : ""}${part}${line.length > at + 50 ? "…" : ""}`,
	);
};

const firstDifference = (line: string, other: string) => {
	let at = 0;
	while (at < line.length && line[at] === other[at]) at += 1;
	return at;
};

const compareLineList = (
	place: string,
	planned: { first: number; lineList: string[] },
	found: string[],
) => {
	const same = planned.lineList.length === found.length;
	if (!same) {
		report(
			place,
			`${planned.lineList.length} lines in the plan, ${found.length} from the record`,
		);
	}
	for (const [index, line] of planned.lineList.entries()) {
		const other = found[index];
		if (line === other) continue;
		const from = firstDifference(line, other ?? "");
		report(
			`${place}, line ${planned.first + index + 1} of the plan, character ${from + 1}`,
			`the plan has ${around(line, from)}, the record gives ${around(other, from)}`,
		);
		if (!same) return;
	}
};

const planLineList = readFileSync(planFile, "utf8").split("\n");
const input: unknown = JSON.parse(readFileSync(inputFile, "utf8"));
const inputMap = isMap(input) ? input : {};
const inputBindings = isMap(inputMap.bindings) ? inputMap.bindings : {};
const inputTask = isMap(inputMap.task) ? inputMap.task : {};
const isKeyText: Test = (found) => (isKey(found) ? null : "expected a key");
const isAny: Test = () => null;
const isOptional =
	(good: (found: unknown) => boolean, wanted: string): Test =>
	(found) =>
		found === null || good(found) ? null : `expected ${wanted}`;
differ(
	"input",
	{
		name: isKeyText,
		bindings: { repository: isKeyText, llm: isKeyText },
		task: isAny,
	},
	input,
);
for (const [name, value] of Object.entries(inputTask)) {
	const found = isMap(value) ? value : {};
	differ(
		`input.task.${name}`,
		{
			limits_time: isOptional(
				(time) => isText(time) && /^[1-9][0-9]*[mh]$/.test(time),
				"minutes or hours, such as 60m or 2h",
			),
			limits_retry: isOptional(
				(retry) => Number.isInteger(retry) && Number(retry) >= 0,
				"a number, 0 or more",
			),
		},
		{ limits_time: null, limits_retry: null, ...found },
	);
}

const planSection = (heading: string) => {
	const first = planLineList.indexOf(heading);
	if (first < 0) {
		report("plan", `has no line ${show(heading)}`);
		return [];
	}
	const length = planLineList
		.slice(first + 1)
		.findIndex((line) => line.startsWith("## "));
	return planLineList.slice(
		first + 1,
		length < 0 ? undefined : first + 1 + length,
	);
};

const goalKeyList = planSection("## Supportive goals").flatMap((line) => {
	if (!line.startsWith("| `")) return [];
	return [line.slice(3, line.indexOf("`", 3))];
});
const endingMark = 'Every story ends with: "';
const endingLine =
	planSection("## Stories").find((line) => line.includes(endingMark)) ?? "";
const ending = endingLine.slice(
	endingLine.indexOf(endingMark) + endingMark.length,
	endingLine.lastIndexOf('"'),
);
if (endingLine === "") report("plan", "does not say how every story ends");

const storyStartList = planLineList.flatMap((line, index) =>
	line.startsWith("### ") ? [index] : [],
);
const chunkList: Chunk[] = storyStartList.map((first, index) => {
	const lineList = trimBlank(
		planLineList.slice(first, storyStartList[index + 1]),
	);
	const goalLine = lineList.find((line) => line.startsWith("- goal: ")) ?? "";
	return {
		name: (lineList[0] ?? "").slice(4),
		goal: goalLine.slice(8).replaceAll("`", ""),
		first,
		lineList,
	};
});
if (chunkList.length === 0) report("plan", "has no story");
for (const { name, goal } of chunkList) {
	if (goalKeyList.includes(goal)) continue;
	report(`story ${name}`, `its goal ${show(goal)} is not a supportive goal`);
}
for (const goal of goalKeyList) {
	if (chunkList.some((chunk) => chunk.goal === goal)) continue;
	report(`supportive goal ${goal}`, "has no task");
}
for (const name of Object.keys(inputTask)) {
	if (chunkList.some((chunk) => chunk.name === name)) continue;
	report(`input.task.${name}`, "is not a story of the plan");
}

const readBody = (place: string, text: string): Body => {
	const lineList = text.split("\n");
	const requirementAt = lineList.indexOf("## Requirement");
	const criterionAt = lineList.indexOf("## Criterion");
	const once = (heading: string) =>
		lineList.filter((line) => line === heading).length === 1;
	const good =
		once("## Requirement") &&
		once("## Criterion") &&
		requirementAt < criterionAt;
	if (!good) {
		report(place, "the text needs one Requirement and then one Criterion");
		return { title: "", requirement: [], criterion: [] };
	}
	const head = trimBlank(lineList.slice(0, requirementAt));
	if (head.length !== 1 || !head[0]?.startsWith("# ")) {
		report(place, "the text needs one title line before the Requirement");
	}
	return {
		title: (head[0] ?? "").slice(2),
		requirement: trimBlank(lineList.slice(requirementAt + 1, criterionAt)),
		criterion: trimBlank(lineList.slice(criterionAt + 1)),
	};
};

const rebuildStory = (place: string, chunk: Chunk, task: Row) => {
	const { record } = task;
	const body = readBody(place, String(record.body));
	const verification = new Map(textMap(record.verification));
	const withoutEnding = body.requirement.slice(0, -2);
	if (body.requirement.slice(-2).join("\n") !== `\n${ending}`) {
		report(`${place} Requirement`, `does not end with ${show(ending)}`);
	}
	const keyList: string[] = [];
	const criterionLineList = body.criterion.map((line) => {
		const close = line.indexOf("**: ");
		const name = line.slice(4, close);
		if (!line.startsWith("- **") || close < 0 || !isKey(name)) {
			report(`${place} Criterion`, `the line ${show(line)} has no key`);
			return line;
		}
		if (keyList.includes(name)) report(`${place} Criterion`, `${name} twice`);
		keyList.push(name);
		if (!verification.has(name)) {
			report(`${place} Criterion ${name}`, "has no command in verification");
		}
		return `${line} → \`${verification.get(name)}\``;
	});
	for (const name of verification.keys()) {
		if (keyList.includes(name)) continue;
		report(`${place} verification.${name}`, "has no Criterion");
	}
	const runnerKeyList = [
		...String(record.body).matchAll(/^- \*\*([a-z0-9-]+)\*\*: \S/gm),
	].map((match) => match[1]);
	if (runnerKeyList.sort().join() !== [...verification.keys()].sort().join()) {
		report(place, `the runner reads the Criterion keys [${runnerKeyList}]`);
	}
	const coding = isMap(record.coding) ? record.coding : {};
	return {
		title: body.title,
		lineList: [
			`### ${record.name}`,
			"",
			`- title: ${body.title}`,
			`- goal: \`${chunk.goal}\``,
			`- type: ${coding.type}`,
			`- dependencies: [${textList(record.dependencies).join(", ")}]`,
			"",
			"#### Requirement",
			"",
			...withoutEnding,
			"",
			"#### Criterion",
			"",
			...criterionLineList,
		],
	};
};

const withoutBody = (record: Value): Value =>
	Object.fromEntries(
		Object.entries(record).filter(([name]) => name !== "body"),
	);

const checkTask = (chunk: Chunk, task: Row, project: Row) => {
	const place = `task ${chunk.name}`;
	const frontmatter = withoutBody(task.record);
	const inputOfTask = inputTask[chunk.name];
	const taskInput = isMap(inputOfTask) ? inputOfTask : {};
	const binding = repositoryBindingByName[String(inputBindings.repository)];
	differ(
		`${place} record`,
		{
			version: 1,
			id: isId("task"),
			project_id: project.record.id,
			name: chunk.name,
			kind: "coding",
			labels: {},
			dependencies: isKeyList,
			bindings: {
				repository: {
					name: inputBindings.repository,
					ref_target: binding?.ref_base,
				},
				llm: { name: inputBindings.llm },
			},
			limits_time: taskInput.limits_time ?? defaultLimit.limits_time,
			limits_retry: taskInput.limits_retry ?? defaultLimit.limits_retry,
			coding: { type: isType },
			verification: isCommandMap,
		},
		frontmatter,
	);
	if (isFresh(task)) {
		differ(
			`${place} state`,
			{
				status: isUnclaimed,
				worker_id: null,
				execution_id: null,
				used_time: 0,
				used_retry: 0,
				available_at: isTime,
				updated_at: isTime,
			},
			task.state,
		);
	}
	const rebuilt = rebuildStory(place, chunk, task);
	compareLineList(place, chunk, rebuilt.lineList);
	const subject = `${isMap(frontmatter.coding) ? frontmatter.coding.type : ""}: ${rebuilt.title}`;
	if (rebuilt.title !== rebuilt.title.trim() || rebuilt.title === "") {
		report(`${place} title`, `${show(subject)} breaks the commit rule`);
	}
};

const checkGraph = (taskRowList: Row[]) => {
	const waiting = new Map(
		taskRowList.map((task): [string, string[]] => [
			String(task.record.name),
			textList(task.record.dependencies),
		]),
	);
	for (const [name, dependencyList] of waiting) {
		for (const dependency of dependencyList) {
			if (waiting.has(dependency)) continue;
			report(`task ${name}`, `its dependency ${dependency} does not exist`);
		}
	}
	for (let removed = true; removed; ) {
		removed = false;
		for (const [name, dependencyList] of waiting) {
			if (dependencyList.some((dependency) => waiting.has(dependency)))
				continue;
			waiting.delete(name);
			removed = true;
		}
	}
	if (waiting.size === 0) return;
	report("dependencies", `a cycle holds or blocks [${[...waiting.keys()]}]`);
};

const checkCommandOnce = (taskRowList: Row[]) => {
	const ownerByCommand = new Map<string, string>();
	for (const task of taskRowList) {
		for (const [name, command] of textMap(task.record.verification)) {
			const place = `task ${task.record.name} verification.${name}`;
			const owner = ownerByCommand.get(command);
			if (owner) report(place, `has the same command as ${owner}`);
			ownerByCommand.set(command, place);
		}
	}
};

const checkProject = (project: Row) => {
	const { body } = project.record;
	const frontmatter = withoutBody(project.record);
	const repositoryName = String(inputBindings.repository);
	const llmName = String(inputBindings.llm);
	const repositoryBinding = repositoryBindingByName[repositoryName];
	const llmBinding = llmBindingByName[llmName];
	if (!repositoryBinding) report("input.bindings.repository", "is not known");
	if (!llmBinding) report("input.bindings.llm", "is not known");
	differ(
		"project record",
		{
			version: 1,
			id: isId("project"),
			name: inputMap.name,
		},
		frontmatter,
	);
	differ(
		"project state",
		{
			status: isProjectStatus,
			bindings: {
				repository: [{ name: repositoryName, ...repositoryBinding }],
				llm: [{ name: llmName, ...llmBinding }],
			},
			updated_at: isTime,
		},
		project.state,
	);
	const end = planLineList.indexOf("## Supportive goals");
	const top = trimBlank(planLineList.slice(0, Math.max(end, 0)));
	compareLineList(
		"project",
		{ first: 0, lineList: top },
		String(body).split("\n"),
	);
	const resultAt = top.indexOf("## Key Results");
	const good =
		top[0]?.startsWith("# ") &&
		top.indexOf("## Objective") === 2 &&
		resultAt > 4 &&
		top.slice(resultAt + 1).some((line) => line.startsWith("- "));
	if (!good)
		report("plan", "needs a title, an Objective and Key Results first");
	if (!repositoryBinding) return;
	const repository = kanthord([
		...["repository", "get"],
		String(repositoryBinding.repository),
	]);
	if (!repository.value) {
		report("repository record", repository.failure);
		return;
	}
	differ(
		"repository record",
		{
			version: 1,
			name: repositoryBinding.repository,
			address: (found: unknown) =>
				isText(found) ? null : "expected a git URL",
			platform: "github",
			template_branch: "{type}/{project}/{task}",
			template_title: "{type}: {title}",
		},
		repository.value,
	);
};

const shell = (command: string, cwd: string) => {
	const ran = spawnSync("sh", ["-c", command], {
		cwd,
		env: { ...process.env, CI: "1" },
		encoding: "utf8",
		timeout: 600_000,
	});
	const tail = `${ran.stdout}${ran.stderr}`.trim().split("\n").slice(-6);
	return { exit_code: ran.status ?? 137, tail: tail.join(" ⏎ ") };
};

const runCommandList = (project: Row, taskRowList: Row[]) => {
	const bindings = isMap(project.state.bindings) ? project.state.bindings : {};
	const binding: unknown = Array.isArray(bindings.repository)
		? bindings.repository[0]
		: null;
	const repository = isMap(binding)
		? kanthord(["repository", "get", String(binding.repository)])
		: null;
	if (!isMap(binding) || !repository?.value) {
		report("commands", "did not run, the repository binding is not readable");
		return "No command ran.";
	}
	const address = String(repository.value.address);
	const temp = mkdtempSync(join(tmpdir(), "kanthord-check-"));
	const clone = join(temp, "clone");
	const status = () =>
		execFileSync("git", ["-C", clone, "status", "--porcelain"], {
			encoding: "utf8",
		});
	const count = { setup: 0, criterion: 0, regression: 0 };
	const total = { setup: 0, criterion: 0, regression: 0 };
	const run = (kind: keyof typeof count, place: string, command: string) => {
		const before = kind === "setup" ? "" : status();
		const ran = shell(command, clone);
		const after = kind === "setup" ? "" : status();
		const pass = kind !== "criterion";
		total[kind] += 1;
		if (after !== before) report(place, `\`${command}\` changes files`);
		if ((ran.exit_code === 0) === pass) {
			count[kind] += 1;
			return true;
		}
		const wanted = pass ? "must pass" : "must fail before the work";
		report(
			place,
			`\`${command}\` ${wanted}, exit code ${ran.exit_code}: ${ran.tail}`,
		);
		return false;
	};
	try {
		execFileSync(
			"git",
			[
				...["clone", "--quiet", "--depth", "1", "--branch"],
				...[String(binding.ref_base), address, clone],
			],
			{ stdio: ["ignore", "pipe", "pipe"] },
		);
		const commit = execFileSync("git", ["-C", clone, "rev-parse", "HEAD"], {
			encoding: "utf8",
		}).trim();
		const place = `On ${binding.ref_base} at ${commit}`;
		const ready = textList(binding.setup).every((command) =>
			run("setup", "setup", command),
		);
		if (!ready) return `${place}: the setup fails, so no command ran.`;
		for (const task of taskRowList.filter(isFresh)) {
			for (const [name, command] of textMap(task.record.verification)) {
				const owner = `task ${task.record.name} verification.${name}`;
				run("criterion", owner, command);
			}
		}
		for (const [name, command] of textMap(binding.regression)) {
			run("regression", `regression.${name}`, command);
		}
		return `${place}: ${count.setup} of ${total.setup} setup commands pass, ${count.criterion} of ${total.criterion} Criterion commands fail, ${count.regression} of ${total.regression} regression commands pass.`;
	} catch (error) {
		report("commands", `did not run: ${String(error).split("\n")[0]}`);
		return "No command ran.";
	} finally {
		rmSync(temp, { recursive: true, force: true });
	}
};

const printTable = (taskRowList: Row[]) => {
	console.log(
		"| Name | Status | Title | Type | Dependencies | Limits | Criteria |",
	);
	console.log("|---|---|---|---|---|---|---|");
	for (const { record, state } of taskRowList) {
		const coding = isMap(record.coding) ? record.coding : {};
		const title = String(record.body).split("\n")[0]?.slice(2);
		const dependencies = textList(record.dependencies).join(", ");
		const limits = `${record.limits_time}, ${record.limits_retry} retries`;
		const count = Object.keys(
			isMap(record.verification) ? record.verification : {},
		).length;
		console.log(
			`| ${record.name} | ${state.status} | ${title} | ${coding.type} | ${dependencies} | ${limits} | ${count} |`,
		);
	}
};

const projectName = String(inputMap.name);
const foundProject = kanthord(["project", "get", projectName]);
if (!foundProject.value) {
	report(`project ${projectName}`, foundProject.failure);
}
const project = foundProject.value && projectRow(foundProject.value);
const summaryList: unknown = foundProject.value?.tasks;
const allTaskList: Row[] = (
	Array.isArray(summaryList) ? summaryList : []
).flatMap((summary: unknown) => {
	if (!isMap(summary) || !isText(summary.name)) {
		const found = JSON.stringify(summary);
		report(`project ${projectName}`, `has a task it cannot read: ${found}`);
		return [];
	}
	const task = kanthord(["task", "get", `${projectName}/${summary.name}`]);
	if (task.value) return [taskRow(task.value)];
	report(`task ${summary.name}`, task.failure);
	return [];
});
const orderedTaskList = chunkList.flatMap((chunk) => {
	const found = allTaskList.filter((task) => task.record.name === chunk.name);
	if (found.length !== 1) {
		report(`story ${chunk.name}`, `${found.length} tasks in the store`);
	}
	return found.slice(0, 1);
});
for (const task of allTaskList) {
	if (chunkList.some((chunk) => chunk.name === task.record.name)) continue;
	report(`task ${task.record.name}`, "is not a story of the plan");
}

let summary = "No command ran.";
if (project) {
	checkProject(project);
	for (const task of orderedTaskList) {
		const chunk = chunkList.find(({ name }) => name === task.record.name);
		if (chunk) checkTask(chunk, task, project);
	}
	checkGraph(allTaskList);
	checkCommandOnce(allTaskList);
	summary = runCommandList(project, allTaskList);
	printTable(orderedTaskList);
	console.log("");
}
const criterionCount = orderedTaskList.reduce(
	(sum, task) => sum + textMap(task.record.verification).length,
	0,
);
console.log(
	`${orderedTaskList.length} tasks of ${chunkList.length} stories, ${criterionCount} Criteria. ${summary}`,
);
for (const difference of differenceList) console.log(`DIFFERENT ${difference}`);
console.log(`${differenceList.length} differences`);
process.exitCode = differenceList.length === 0 ? 0 : 1;
