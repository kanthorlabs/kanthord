import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const xdg = (name, fallback) => process.env[name] ?? join(homedir(), fallback);
const config = JSON.parse(
	readFileSync(
		join(xdg("XDG_CONFIG_HOME", ".config"), "kanthord/config.json"),
		"utf8",
	),
);

export const store = config.store
	? fileURLToPath(config.store)
	: join(xdg("XDG_DATA_HOME", ".local/share"), "kanthord");
export const workerState = join(
	xdg("XDG_STATE_HOME", ".local/state"),
	"kanthord",
	config.worker.name,
);

export const readRecord = (file) => {
	const text = readFileSync(file, "utf8");
	const end = text.indexOf("\n---", 4);
	if (!text.startsWith("---\n") || end < 0)
		throw new Error(`${file} has no frontmatter`);
	return { ...parse(text.slice(4, end)), body: text.slice(end + 4).trim() };
};

const findRow = (directory, name) =>
	(existsSync(directory) ? readdirSync(directory) : [])
		.map((entry) => join(directory, entry))
		.filter((path) => existsSync(join(path, "record.md")))
		.map((path) => ({ path, record: readRecord(join(path, "record.md")) }))
		.find(({ record }) => record.name === name);

export const findTask = (projectName, taskName) => {
	const project = findRow(join(store, "project"), projectName);
	if (!project) throw new Error(`no project ${projectName}`);
	const task = findRow(join(project.path, "task"), taskName);
	if (!task)
		throw new Error(`no task ${taskName} in the project ${projectName}`);
	return task;
};
