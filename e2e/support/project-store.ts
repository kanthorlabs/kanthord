import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runAtHome, writeText } from "./home.ts";
import { locateProject } from "./project.ts";

type FileParams = { record?: string; state?: string };

export const epicId = "project_01a2adaa-de38-7bde-97ca-644fbfac73c2";

export const epicRecord = readFileSync(
	join(import.meta.dirname, "project-record.md"),
	"utf8",
);

export const epicState = readFileSync(
	join(import.meta.dirname, "project-state.txt"),
	"utf8",
);

export const renderStoredRecord = (id: string, name: string) =>
	epicRecord.replace(epicId, id).replace("name: skeleton", `name: ${name}`);

export const writeStoredProject = (
	home: string,
	id: string,
	params: FileParams,
) => {
	const folder = locateProject(home, id);
	const { record, state } = params;
	if (record !== undefined) writeText(join(folder, "record.md"), record);
	if (state !== undefined) writeText(join(folder, "state.json"), state);
};

export const showProject = (home: string, project: string) =>
	runAtHome(home, ["--json", "project", "get", project]);

export const showProjectList = (home: string) =>
	runAtHome(home, ["--json", "project", "list"]);
