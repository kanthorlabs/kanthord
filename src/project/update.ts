import { z } from "zod";
import { refuseConnection } from "../connection.ts";
import type { Refusal } from "../error.ts";
import { open } from "../store/open.ts";
import { notFound, type Store } from "../store/store.ts";
import { type ProjectFile, readProjectFile, renderChecked } from "./draft.ts";
import { getProject, refuseUnknown } from "./get.ts";
import {
	type ProjectEntry,
	projectArgumentSchema,
	type projectIdSchema,
	readStored,
} from "./record.ts";
import {
	refuseConflict,
	refuseFile,
	refuseImmutable,
	refuseLocked,
} from "./refusal.ts";

const urlSchema = z.string().min(1);

const roundLimit = 10;

const requestSchema = z.strictObject({
	project: projectArgumentSchema,
	file: z.string().min(1),
});

type Request = z.infer<typeof requestSchema>;

type Replacing = { id: z.infer<typeof projectIdSchema>; given: ProjectFile };

type Round = { text: string; version: string };

const locateRecord = (id: string) =>
	({ kind: "project", key: id, file: "record" }) as const;

const readRound = async (
	store: Store,
	{ id, given }: Replacing,
): Promise<Round | Refusal> => {
	const recordFile = locateRecord(id);
	const found = await store.get(recordFile);
	if (found === notFound) return refuseUnknown(id);
	const read = readStored(found.text);
	if (!("record" in read)) {
		return refuseFile(store.locate(recordFile), read.property);
	}
	if (read.record.id !== id) {
		return refuseFile(store.locate(recordFile), "id");
	}
	const { path, draft } = given;
	if (draft.name !== read.record.name) return refuseImmutable(path, "name");
	const rendered = renderChecked(path, { ...draft, id });
	if ("failure" in rendered) return rendered;
	return { text: rendered.text, version: found.version };
};

const replaceRecord = async (
	url: string,
	replacing: Replacing,
): Promise<Refusal | undefined> => {
	const store = open(url);
	const recordFile = locateRecord(replacing.id);
	for (let round = 0; round < roundLimit; round += 1) {
		const next = await readRound(store, replacing);
		if ("failure" in next) return next;
		const ifVersion = next.version;
		const result = await store.upsert(recordFile, next.text, { ifVersion });
		if (result === "locked") return refuseLocked(store.locate(recordFile));
		if (result === "written") return undefined;
	}
	return refuseConflict(store.locate(recordFile));
};

export const updateProject = async (
	url: string,
	request: Request,
): Promise<ProjectEntry> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedRequest = z.parse(requestSchema, request);
	const found = await getProject(checkedUrl, checkedRequest.project);
	if ("failure" in found) return found;
	const given = await readProjectFile(checkedRequest.file);
	if ("failure" in given) return given;
	const { id } = found.project;
	const refused = await replaceRecord(checkedUrl, { id, given }).catch(() =>
		refuseConnection(checkedUrl),
	);
	return refused ?? getProject(checkedUrl, id);
};
