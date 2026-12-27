import { z } from "zod";
import type { Failure, Refusal } from "../error.ts";
import { open } from "../store/open.ts";
import { notFound } from "../store/store.ts";
import { parseRecord, type RepositoryEntry } from "./record.ts";

const urlSchema = z.string().min(1);

type Listed = { entryList: RepositoryEntry[] };

const readStore = async (url: string) => {
	const store = open(url);
	const keyList = await store.list("repository");
	return Promise.all(
		keyList.map(async (key) => {
			const recordFile = { kind: "repository", key, file: "record" } as const;
			const found = await store.get(recordFile);
			return { key, file: store.locate(recordFile), found };
		}),
	);
};

export const listRepository = async (
	url: string,
): Promise<Listed | Refusal> => {
	const checkedUrl = z.parse(urlSchema, url);
	const storedList = await readStore(checkedUrl).catch(() => undefined);
	if (storedList === undefined) {
		const failure: Failure = {
			code: "error.store.connection.failed",
			message: "The store cannot be read.",
			detail: { store: checkedUrl },
		};
		return { failure };
	}
	const entryList = storedList.flatMap(({ key, file, found }) =>
		found === notFound ? [] : [parseRecord(found.text, { key, file })],
	);
	return { entryList };
};
