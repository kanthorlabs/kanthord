import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { runAtHome, writeText } from "./home.ts";
import { locateProject } from "./project.ts";
import { textSchema } from "./schema.ts";

type FileParams = { record?: string; state?: string };

const fileParamsSchema = z.strictObject({
	record: textSchema.optional(),
	state: textSchema.optional(),
});

export const epicId = "project_01a2adaa-de38-7bde-97ca-644fbfac73c2";

export const epicRecord = await readFile(
	join(import.meta.dirname, "project-record.md"),
	"utf8",
);

export const epicState = await readFile(
	join(import.meta.dirname, "project-state.txt"),
	"utf8",
);

export const renderStoredRecord = (id: string, name: string) => {
	const checkedId = z.parse(textSchema, id);
	const checkedName = z.parse(textSchema, name);
	return epicRecord
		.replace(epicId, checkedId)
		.replace("name: skeleton", `name: ${checkedName}`);
};

export const writeStoredProject = async (
	home: string,
	id: string,
	params: FileParams,
) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedId = z.parse(textSchema, id);
	const checkedParams = z.parse(fileParamsSchema, params);
	const folder = locateProject(checkedHome, checkedId);
	const { record, state } = checkedParams;
	if (record !== undefined) await writeText(join(folder, "record.md"), record);
	if (state !== undefined) await writeText(join(folder, "state.json"), state);
};

export const showProject = (home: string, project: string) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedProject = z.parse(textSchema, project);
	return runAtHome(checkedHome, ["--json", "project", "get", checkedProject]);
};

export const showProjectList = (home: string) => {
	const checkedHome = z.parse(textSchema, home);
	return runAtHome(checkedHome, ["--json", "project", "list"]);
};
