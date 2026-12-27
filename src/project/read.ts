import { z } from "zod";
import { open } from "../store/open.ts";
import { notFound } from "../store/store.ts";
import { type ProjectEntry, readState, readStored } from "./record.ts";
import { refuseFile } from "./refusal.ts";

const urlSchema = z.string().min(1);

const folderSchema = z.string().min(1);

export const readProject = async (
	url: string,
	folder: string,
): Promise<ProjectEntry | typeof notFound> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedFolder = z.parse(folderSchema, folder);
	const store = open(checkedUrl);
	const target = { kind: "project", key: checkedFolder } as const;
	const recordFile = { ...target, file: "record" } as const;
	const stateFile = { ...target, file: "state" } as const;
	const foundRecord = await store.get(recordFile);
	if (foundRecord === notFound) return notFound;
	const stored = readStored(foundRecord.text);
	if (!("record" in stored)) {
		return refuseFile(store.locate(recordFile), stored.property);
	}
	const { version, id, name, title, objective, key_results } = stored.record;
	if (id !== checkedFolder) return refuseFile(store.locate(recordFile), "id");
	const foundState = await store.get(stateFile);
	if (foundState === notFound) {
		return refuseFile(store.locate(stateFile), undefined);
	}
	const read = readState(foundState.text);
	if (!("state" in read)) {
		return refuseFile(store.locate(stateFile), read.property);
	}
	const { state } = read;
	return {
		project: { version, id, name, title, objective, key_results, state },
	};
};
