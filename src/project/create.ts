import { randomUUIDv7 } from "node:crypto";
import { z } from "zod";
import { refuseConnection } from "../connection.ts";
import type { Failure, Refusal } from "../error.ts";
import { open } from "../store/open.ts";
import { absent, notFound, type Store } from "../store/store.ts";
import { readProjectFile, renderChecked } from "./draft.ts";
import { type ProjectEntry, readStored, stateSchema } from "./record.ts";

const urlSchema = z.string().min(1);

const fileSchema = z.string().min(1);

type ProjectText = { id: string; state: string; record: string };

const refuse = (failure: Failure): Refusal => ({ failure });

const refuseTaken = (name: string) =>
	refuse({
		code: "error.project.name.taken",
		message: "The store has a project with this name.",
		detail: { name },
	});

const hasProject = async (store: Store, name: string) => {
	const keyList = await store.list({ kind: "project" });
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
): Promise<ProjectEntry> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedFile = z.parse(fileSchema, file);
	const given = await readProjectFile(checkedFile);
	if ("failure" in given) return given;
	const { path, draft } = given;
	const { name } = draft;
	const store = open(checkedUrl);
	const isTaken = await hasProject(store, name).catch(() => undefined);
	if (isTaken === undefined) return refuseConnection(checkedUrl);
	if (isTaken) return refuseTaken(name);
	const id = `project_${randomUUIDv7()}` as const;
	const rendered = renderChecked(path, { ...draft, id });
	if ("failure" in rendered) return rendered;
	const state = stateSchema.parse({
		status: "stopped",
		bindings: { repository: [], llm: [] },
		updated_at: Date.now(),
	});
	const isWritten = await writeProject(store, {
		id,
		state: `${JSON.stringify(state, null, 2)}\n`,
		record: rendered.text,
	}).catch(() => false);
	if (!isWritten) return refuseConnection(checkedUrl);
	const { version, title, objective, key_results } = rendered.record;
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
