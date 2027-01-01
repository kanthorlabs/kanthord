import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { bindApi, createBindable, mustBind, projectName } from "./bind.ts";
import { hasPath } from "./file.ts";
import {
	locateStore,
	readLineList,
	runAtHome,
	startAtHome,
	writeText,
} from "./home.ts";
import {
	createProject,
	locateProject,
	projectText,
	writeProjectFile,
} from "./project.ts";

type Place = { path: string; id: string };

type CreateTaskParams = { optionList: string[] };

type Named = { name: string; project: string };

type ChangeParams = { from: string; to: string };

type Variant = { name: string; text: string };

type Dependent = { name: string; dependencyList: string[] };

export const secondProjectName = "billing";

export const storedTaskId = "task_01a2a0a9-8db5-7000-8000-000000000002";

export const storedProjectId = "project_01a2a0a9-8db5-7000-8000-000000000001";

export const storedTaskText =
	"---\nversion: 1\nid: task_01a2a0a9-8db5-7000-8000-000000000002\nproject_id: project_01a2a0a9-8db5-7000-8000-000000000001\nname: password-reset-endpoint\nkind: coding\nlabels: {}\ndependencies: []\nbindings:\n  repository:\n    name: api\n    ref_target: main\n  llm:\n    name: luna\nlimits_time: 60m\nlimits_retry: 3\ncoding:\n  type: feat\nverification:\n  fresh-link: node --test e2e/reset-fresh.test.ts\n  used-link: node --test e2e/reset-used.test.ts\n---\n\n# Add the password reset endpoint\n\n## Requirement\n\nWhat exists now, what to build, and what must not change.\n\n## Criterion\n\n- **fresh-link**: A fresh link changes the password.\n- **used-link**: A used link is refused with 410.\n";

export const taskText = storedTaskText
	.replace(`id: ${storedTaskId}\nproject_id: ${storedProjectId}\n`, "")
	.replace("ref_target: main", "ref_target: null")
	.replace("labels: {}", "# where the task can run\nlabels: {}");

export const createTaskHome = async () => {
	const home = await createBindable();
	const bound = await bindApi(home.path, ["--ref-base", "main"]);
	assert.equal(bound.status, 0, bound.stderr);
	await mustBind(home.path, [
		projectName,
		"llm",
		"luna",
		"scripted/happy-path:high",
	]);
	return home;
};

export const writeTaskFile = async (home: string, text: string) => {
	const path = join(home, "task.md");
	await writeText(path, text);
	return path;
};

export const createTask = (
	home: string,
	file: string,
	params: CreateTaskParams = { optionList: [] },
) =>
	runAtHome(home, [
		"--json",
		"task",
		"create",
		file,
		"--project",
		projectName,
		...params.optionList,
	]);

export const writeNamedFile = (home: string, name: string) =>
	writeVariant(home, { name, text: taskText });

export const writeVariant = async (home: string, { name, text }: Variant) => {
	const path = join(home, `${name}.md`);
	await writeText(path, text.replace("password-reset-endpoint", name));
	return path;
};

export const dependencyText = (dependencyList: string[]) =>
	taskText.replace(
		"dependencies: []",
		`dependencies: [${dependencyList.join(", ")}]`,
	);

export const writeDependent = (
	home: string,
	{ name, dependencyList }: Dependent,
) => writeVariant(home, { name, text: dependencyText(dependencyList) });

export const createTaskList = (
	home: string,
	fileList: string[],
	params: CreateTaskParams = { optionList: [] },
) =>
	runAtHome(home, [
		"--json",
		"task",
		"create",
		...fileList,
		"--project",
		projectName,
		...params.optionList,
	]);

export const mustCreateGraph = async (
	home: string,
	dependencyListByName: Record<string, string[]>,
) => {
	const fileList = await Promise.all(
		Object.entries(dependencyListByName).map(([name, dependencyList]) =>
			writeDependent(home, { name, dependencyList }),
		),
	);
	const result = await createTaskList(home, fileList);
	assert.equal(result.status, 0, result.stderr);
	return new Map<string, string>(
		readLineList(result.stdout).map(({ name, id }) => [name, id]),
	);
};

export const readStoreText = async (home: string) => {
	const entryList = await readdir(locateStore(home), {
		recursive: true,
		withFileTypes: true,
	});
	const pathList = entryList
		.filter((entry) => entry.isFile())
		.map((entry) => join(entry.parentPath, entry.name))
		.sort();
	return Promise.all(
		pathList.map(async (path) => [path, await readFile(path, "utf8")]),
	);
};

const locateTaskFolder = (home: string, projectId: string) =>
	join(locateProject(home, projectId), "task");

export const listTask = async (home: string, projectId: string) => {
	const folder = locateTaskFolder(home, projectId);
	return (await hasPath(folder)) ? (await readdir(folder)).sort() : [];
};

export const locateTask = ({ path, id }: Place, taskId: string) =>
	join(locateTaskFolder(path, id), taskId);

export const readTaskFile = (folder: string, name: string) =>
	readFile(join(folder, name), "utf8");

export const createSecondProject = async (home: string): Promise<string> => {
	const text = projectText.replace(projectName, secondProjectName);
	const file = await writeProjectFile(home, text);
	const result = await createProject(home, file);
	assert.equal(result.status, 0, result.stderr);
	const bindList = [
		["repository", "api", "local/api", "--ref-base", "main"],
		["llm", "luna", "scripted/happy-path:high"],
	];
	for (const argumentList of bindList) {
		await mustBind(home, [secondProjectName, ...argumentList]);
	}
	return JSON.parse(result.stdout).id;
};

export const runTask = (home: string, argumentList: string[]) =>
	runAtHome(home, ["--json", "task", ...argumentList]);

export const mustCreateTask = async (
	home: string,
	{ name, project }: Named,
) => {
	const text = taskText.replace("password-reset-endpoint", name);
	const file = await writeTaskFile(home, text);
	const result = await runTask(home, ["create", file, "--project", project]);
	assert.equal(result.status, 0, result.stderr);
	const id: string = JSON.parse(result.stdout).id;
	return { id, name, line: result.stdout };
};

export const mustRunTask = async (home: string, argumentList: string[]) => {
	const result = await runTask(home, argumentList);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	return result.stdout;
};

export const startTask = (home: string, argumentList: string[]) =>
	startAtHome(home, ["--json", "task", ...argumentList]);

export const changeFile = async (path: string, { from, to }: ChangeParams) => {
	const text = await readFile(path, "utf8");
	assert.ok(text.includes(from), `${path}: ${from}`);
	await writeText(
		path,
		text.replace(from, () => to),
	);
};
