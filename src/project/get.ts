import { z } from "zod";
import { refuseConnection } from "../connection.ts";
import type { Refusal } from "../error.ts";
import { open } from "../store/open.ts";
import { notFound } from "../store/store.ts";
import { listProject } from "./list.ts";
import { readProject } from "./read.ts";
import {
	type ProjectEntry,
	projectArgumentSchema,
	projectIdSchema,
} from "./record.ts";

const urlSchema = z.string().min(1);

const findById = async (url: string, id: string) => {
	const keyList = await open(url).list({ kind: "project" });
	return keyList.includes(id) ? readProject(url, id) : notFound;
};

const findByName = async (url: string, name: string) => {
	const listed = await listProject(url);
	if ("failure" in listed) return listed;
	const found = listed.entryList.find(
		(entry) => "project" in entry && entry.project.name === name,
	);
	return found ?? notFound;
};

export const refuseUnknown = (project: string): Refusal => {
	const checkedProject = z.parse(projectArgumentSchema, project);
	return {
		failure: {
			code: "error.store.project.unknown",
			message: "The store has no such project.",
			detail: { project: checkedProject },
		},
	};
};

export const getProject = async (
	url: string,
	project: string,
): Promise<ProjectEntry> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedProject = z.parse(projectArgumentSchema, project);
	const isId = projectIdSchema.safeParse(checkedProject).success;
	const find = isId ? findById : findByName;
	const found = await find(checkedUrl, checkedProject).catch(() =>
		refuseConnection(checkedUrl),
	);
	return found === notFound ? refuseUnknown(checkedProject) : found;
};
