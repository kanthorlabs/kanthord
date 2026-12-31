import { z } from "zod";
import { refuseConnection } from "../connection.ts";
import type { Refusal } from "../error.ts";
import { open } from "../store/open.ts";
import { notFound } from "../store/store.ts";
import {
	parseRecord,
	type RepositoryEntry,
	repositoryNameSchema,
} from "./record.ts";

const urlSchema = z.string().min(1);

const readStore = async (url: string, name: string) => {
	const store = open(url);
	const recordFile = {
		kind: "repository",
		key: name,
		file: "record",
	} as const;
	const keyList = await store.list({ kind: "repository" });
	const found = keyList.includes(name) ? await store.get(recordFile) : notFound;
	return { file: store.locate(recordFile), found };
};

const refuseUnknown = (name: string): Refusal => ({
	failure: {
		code: "error.store.repository.unknown",
		message: "The store has no such repository.",
		detail: { repository: name },
	},
});

export const getRepository = async (
	url: string,
	name: string,
): Promise<RepositoryEntry> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedName = z.parse(repositoryNameSchema, name);
	const stored = await readStore(checkedUrl, checkedName).catch(
		() => undefined,
	);
	if (stored === undefined) return refuseConnection(checkedUrl);
	const { file, found } = stored;
	if (found === notFound) return refuseUnknown(checkedName);
	return parseRecord(found.text, { key: checkedName, file });
};
