import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import {
	bindApi,
	copyBindable,
	createBindable,
	mustBind,
	projectName,
} from "./bind.ts";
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
import { placeSchema, textListSchema, textSchema } from "./schema.ts";

type Place = { path: string; id: string };

type CreateTaskParams = { optionList: string[] };

type Named = { name: string; project: string };

type ChangeParams = { from: string; to: string };

type Variant = { name: string; text: string };

type Dependent = { name: string; dependencyList: string[] };

const createTaskParamsSchema = z.strictObject({ optionList: textListSchema });

const namedSchema = z.object({ name: textSchema, project: textSchema });

const changeSchema = z.object({ from: textSchema, to: textSchema });

const variantSchema = z.object({ name: textSchema, text: textSchema });

const dependentSchema = z.object({
	name: textSchema,
	dependencyList: textListSchema,
});

const dependencyListByNameSchema = z.record(textSchema, textListSchema);

export const secondProjectName = "billing";

export const storedTaskId = "task_01a2a0a9-8db5-7000-8000-000000000002";

export const storedProjectId = "project_01a2a0a9-8db5-7000-8000-000000000001";

export const storedTaskText =
	"---\nversion: 1\nid: task_01a2a0a9-8db5-7000-8000-000000000002\nproject_id: project_01a2a0a9-8db5-7000-8000-000000000001\nname: password-reset-endpoint\nkind: coding\nlabels: {}\ndependencies: []\nbindings:\n  repository:\n    name: api\n    ref_target: main\n  llm:\n    name: luna\nlimits_time: 60m\nlimits_retry: 3\ncoding:\n  type: feat\nverification:\n  fresh-link: node --test e2e/reset-fresh.test.ts\n  used-link: node --test e2e/reset-used.test.ts\n---\n\n# Add the password reset endpoint\n\n## Requirement\n\nWhat exists now, what to build, and what must not change.\n\n## Criterion\n\n- **fresh-link**: A fresh link changes the password.\n- **used-link**: A used link is refused with 410.\n";

export const taskText = storedTaskText
	.replace(`id: ${storedTaskId}\nproject_id: ${storedProjectId}\n`, "")
	.replace("ref_target: main", "ref_target: null")
	.replace("labels: {}", "# where the task can run\nlabels: {}");

const buildTaskHome = async () => {
	const home = await createBindable();
	process.once("beforeExit", () => home.remove());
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

let preparedTaskHome: ReturnType<typeof buildTaskHome> | undefined;

export const createTaskHome = async () => {
	preparedTaskHome ??= buildTaskHome();
	return copyBindable(await preparedTaskHome);
};

export const writeTaskFile = async (home: string, text: string) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedText = z.parse(textSchema, text);
	const path = join(checkedHome, "task.md");
	await writeText(path, checkedText);
	return path;
};

export const createTask = (
	home: string,
	file: string,
	params: CreateTaskParams = { optionList: [] },
) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedFile = z.parse(textSchema, file);
	const checkedParams = z.parse(createTaskParamsSchema, params);
	return runAtHome(checkedHome, [
		"--json",
		"task",
		"create",
		checkedFile,
		"--project",
		projectName,
		...checkedParams.optionList,
	]);
};

export const writeNamedFile = (home: string, name: string) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedName = z.parse(textSchema, name);
	return writeVariant(checkedHome, { name: checkedName, text: taskText });
};

export const writeVariant = async (home: string, variant: Variant) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedVariant = z.parse(variantSchema, variant);
	const { name, text } = checkedVariant;
	const path = join(checkedHome, `${name}.md`);
	await writeText(path, text.replace("password-reset-endpoint", name));
	return path;
};

export const dependencyText = (dependencyList: string[]) => {
	const checkedDependencyList = z.parse(textListSchema, dependencyList);
	return taskText.replace(
		"dependencies: []",
		`dependencies: [${checkedDependencyList.join(", ")}]`,
	);
};

export const writeDependent = (home: string, dependent: Dependent) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedDependent = z.parse(dependentSchema, dependent);
	const { name, dependencyList } = checkedDependent;
	return writeVariant(checkedHome, {
		name,
		text: dependencyText(dependencyList),
	});
};

export const createTaskList = (
	home: string,
	fileList: string[],
	params: CreateTaskParams = { optionList: [] },
) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedFileList = z.parse(textListSchema, fileList);
	const checkedParams = z.parse(createTaskParamsSchema, params);
	return runAtHome(checkedHome, [
		"--json",
		"task",
		"create",
		...checkedFileList,
		"--project",
		projectName,
		...checkedParams.optionList,
	]);
};

export const mustCreateGraph = async (
	home: string,
	dependencyListByName: Record<string, string[]>,
) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedDependencyListByName = z.parse(
		dependencyListByNameSchema,
		dependencyListByName,
	);
	const fileList = await Promise.all(
		Object.entries(checkedDependencyListByName).map(([name, dependencyList]) =>
			writeDependent(checkedHome, { name, dependencyList }),
		),
	);
	const result = await createTaskList(checkedHome, fileList);
	assert.equal(result.status, 0, result.stderr);
	return new Map<string, string>(
		readLineList(result.stdout).map(({ name, id }) => [name, id]),
	);
};

export const readStoreText = async (home: string) => {
	const checkedHome = z.parse(textSchema, home);
	const entryList = await readdir(locateStore(checkedHome), {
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
	const checkedHome = z.parse(textSchema, home);
	const checkedProjectId = z.parse(textSchema, projectId);
	const folder = locateTaskFolder(checkedHome, checkedProjectId);
	return (await hasPath(folder)) ? (await readdir(folder)).sort() : [];
};

export const locateTask = (place: Place, taskId: string) => {
	const checkedPlace = z.parse(placeSchema, place);
	const checkedTaskId = z.parse(textSchema, taskId);
	const { path, id } = checkedPlace;
	return join(locateTaskFolder(path, id), checkedTaskId);
};

export const readTaskFile = (folder: string, name: string) => {
	const checkedFolder = z.parse(textSchema, folder);
	const checkedName = z.parse(textSchema, name);
	return readFile(join(checkedFolder, checkedName), "utf8");
};

export const createSecondProject = async (home: string): Promise<string> => {
	const checkedHome = z.parse(textSchema, home);
	const text = projectText.replace(projectName, secondProjectName);
	const file = await writeProjectFile(checkedHome, text);
	const result = await createProject(checkedHome, file);
	assert.equal(result.status, 0, result.stderr);
	const bindList = [
		["repository", "api", "local/api", "--ref-base", "main"],
		["llm", "luna", "scripted/happy-path:high"],
	];
	for (const argumentList of bindList) {
		await mustBind(checkedHome, [secondProjectName, ...argumentList]);
	}
	return JSON.parse(result.stdout).id;
};

export const runTask = (home: string, argumentList: string[]) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedArgumentList = z.parse(textListSchema, argumentList);
	return runAtHome(checkedHome, ["--json", "task", ...checkedArgumentList]);
};

export const mustCreateTask = async (home: string, named: Named) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedNamed = z.parse(namedSchema, named);
	const { name, project } = checkedNamed;
	const text = taskText.replace("password-reset-endpoint", name);
	const file = await writeTaskFile(checkedHome, text);
	const result = await runTask(checkedHome, [
		"create",
		file,
		"--project",
		project,
	]);
	assert.equal(result.status, 0, result.stderr);
	const id: string = JSON.parse(result.stdout).id;
	return { id, name, line: result.stdout };
};

export const mustRunTask = async (home: string, argumentList: string[]) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedArgumentList = z.parse(textListSchema, argumentList);
	const result = await runTask(checkedHome, checkedArgumentList);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	return result.stdout;
};

export const startTask = (home: string, argumentList: string[]) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedArgumentList = z.parse(textListSchema, argumentList);
	return startAtHome(checkedHome, ["--json", "task", ...checkedArgumentList]);
};

export const changeFile = async (path: string, change: ChangeParams) => {
	const checkedPath = z.parse(textSchema, path);
	const checkedChange = z.parse(changeSchema, change);
	const { from, to } = checkedChange;
	const text = await readFile(checkedPath, "utf8");
	assert.ok(text.includes(from), `${checkedPath}: ${from}`);
	await writeText(
		checkedPath,
		text.replace(from, () => to),
	);
};
