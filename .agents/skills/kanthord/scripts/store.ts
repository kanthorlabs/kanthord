import { randomUUIDv7 } from "node:crypto";
import {
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	renameSync,
	writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export type Failure = {
	code: string;
	message: string;
	detail: Record<string, unknown>;
};
export type Evidence = Record<string, { exit_code: number; output: string }>;
export type TaskState = {
	status: string;
	worker_id: string | null;
	execution_id: string | null;
	used_time: number;
	used_retry: number;
	available_at: number;
	updated_at: number;
};

const install =
	process.env.PI_MANAGED_INSTALL_ROOT ?? join(homedir(), ".pi/agent/install");
const version = readFileSync(join(install, "current-version"), "utf8").trim();
const yaml = createRequire(
	join(install, "releases", version, "node_modules", "resolve.js"),
)("yaml");

const xdg = (name: string, fallback: string) =>
	process.env[name] ?? join(homedir(), fallback);

export const config = JSON.parse(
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

export const readJson = (file: string) =>
	JSON.parse(readFileSync(file, "utf8"));

export const writeJson = (file: string, value: unknown) => {
	const next = `${file}.${process.pid}.tmp`;
	writeFileSync(next, `${JSON.stringify(value, null, 2)}\n`);
	renameSync(next, file);
};

export const readRecord = (file: string) => {
	const text = readFileSync(file, "utf8");
	const end = text.indexOf("\n---", 4);
	if (!text.startsWith("---\n") || end < 0) {
		throw new Error(`${file} has no frontmatter`);
	}
	return {
		...yaml.parse(text.slice(4, end)),
		body: text.slice(end + 4).trim(),
	};
};

const rowList = (directory: string) =>
	existsSync(directory)
		? readdirSync(directory)
				.map((id) => join(directory, id))
				.filter((path) => existsSync(join(path, "record.md")))
				.map((path) => ({
					path,
					record: readRecord(join(path, "record.md")),
					state: readJson(join(path, "state.json")),
				}))
		: [];

export const projectList = () => rowList(join(store, "project"));
export const taskList = (project: string) => rowList(join(project, "task"));

export const createExecution = (taskPath: string, taskId: string) => {
	const id = `execution_${randomUUIDv7()}`;
	const path = join(taskPath, "execution", id);
	mkdirSync(path, { recursive: true });
	writeFileSync(
		join(path, "record.md"),
		`---\nid: ${id}\ntask_id: ${taskId}\nworker_id: ${config.worker.name}\n---\n`,
	);
	writeJson(join(path, "state.json"), {
		outcome: null,
		error: null,
		evidence: {},
		updated_at: Date.now(),
	});
	return id;
};

export const updateExecution = (
	taskPath: string,
	id: string,
	change: { error?: Failure | null; evidence?: Evidence },
) => {
	const file = join(taskPath, "execution", id, "state.json");
	writeJson(file, { ...readJson(file), ...change, updated_at: Date.now() });
};
