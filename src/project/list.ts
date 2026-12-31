import { z } from "zod";
import { refuseConnection } from "../connection.ts";
import type { Refusal } from "../error.ts";
import { open } from "../store/open.ts";
import { notFound } from "../store/store.ts";
import { readProject } from "./read.ts";
import type { ProjectEntry } from "./record.ts";

const urlSchema = z.string().min(1);

type Listed = { entryList: ProjectEntry[] };

const readStore = async (url: string) => {
	const keyList = await open(url).list({ kind: "project" });
	return Promise.all(keyList.map((key) => readProject(url, key)));
};

export const listProject = async (url: string): Promise<Listed | Refusal> => {
	const checkedUrl = z.parse(urlSchema, url);
	const readList = await readStore(checkedUrl).catch(() => undefined);
	if (readList === undefined) return refuseConnection(checkedUrl);
	return { entryList: readList.filter((entry) => entry !== notFound) };
};
