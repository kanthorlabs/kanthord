import { randomUUIDv7 } from "node:crypto";
import { resolve } from "node:path";
import { z } from "zod";
import { refuseConnection } from "../connection.ts";
import type { Failure, Refusal } from "../error.ts";
import { load } from "../store/load.ts";
import { open } from "../store/open.ts";
import { absent, notFound, type Store } from "../store/store.ts";
import {
	type Project,
	readDraft,
	readStored,
	renderRecord,
	stateSchema,
} from "./record.ts";

const urlSchema = z.string().min(1);

const fileSchema = z.string().min(1);

const comparedList = ["title", "objective", "key_results"] as const;

type Added = { project: Project };

type Created = Added | Refusal;

type ProjectText = { id: string; state: string; record: string };

const refuse = (failure: Failure): Refusal => ({ failure });

const refuseFile = (file: string, property: string | undefined) => {
	if (property === undefined) {
		return refuse({
			code: "error.project.record.unreadable",
			message: "The file cannot be read.",
			detail: { file },
		});
	}
	return refuse({
		code: "error.project.record.invalid",
		message: "The record is invalid.",
		detail: { file, property },
	});
};

const refuseTaken = (name: string) =>
	refuse({
		code: "error.project.name.taken",
		message: "The store has a project with this name.",
		detail: { name },
	});

const hasProject = async (store: Store, name: string) => {
	const keyList = await store.list("project");
	const nameList = await Promise.all(
		keyList.map(async (key) => {
			const found = await store.get({ kind: "project", key, file: "record" });
			if (found === notFound) return undefined;
			const stored = readStored(found.text);
			const isValid = "record" in stored && stored.record.id === key;
			return isValid ? stored.record.name : undefined;
		}),
	);
	return nameList.includes(name);
};

const writeProject = async (
	store: Store,
	{ id, state, record }: ProjectText,
) => {
	const target = { kind: "project", key: id } as const;
	const params = { ifVersion: absent };
	const first = await store.upsert({ ...target, file: "state" }, state, params);
	if (first !== "written") return false;
	const last = await store.upsert(
		{ ...target, file: "record" },
		record,
		params,
	);
	return last === "written";
};

export const createProject = async (
	url: string,
	file: string,
): Promise<Created> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedFile = z.parse(fileSchema, file);
	const path = resolve(checkedFile);
	const text = await load(path).catch(() => notFound);
	if (text === notFound) return refuseFile(path, undefined);
	const draft = readDraft(text);
	if (!("record" in draft)) return refuseFile(path, draft.property);
	const { name } = draft.record;
	const store = open(checkedUrl);
	const isTaken = await hasProject(store, name).catch(() => undefined);
	if (isTaken === undefined) return refuseConnection(checkedUrl);
	if (isTaken) return refuseTaken(name);
	const id = `project_${randomUUIDv7()}` as const;
	const record = renderRecord({ ...draft.record, id });
	const stored = readStored(record);
	if (!("record" in stored)) return refuseFile(path, stored.property);
	const changed = comparedList.find(
		(property) =>
			JSON.stringify(stored.record[property]) !==
			JSON.stringify(draft.record[property]),
	);
	if (changed !== undefined) return refuseFile(path, changed);
	const state = stateSchema.parse({
		status: "stopped",
		bindings: { repository: [], llm: [] },
		updated_at: Date.now(),
	});
	const isWritten = await writeProject(store, {
		id,
		state: `${JSON.stringify(state, null, 2)}\n`,
		record,
	}).catch(() => false);
	if (!isWritten) return refuseConnection(checkedUrl);
	const { version, title, objective, key_results } = stored.record;
	return {
		project: {
			version,
			id,
			name,
			title,
			objective,
			key_results,
			state,
		},
	};
};
