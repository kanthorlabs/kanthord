import { z } from "zod";

export const fileList = ["record", "state"] as const;
export const absent = "absent";
export const notFound = "not_found";
export const upsertResultList = ["written", "conflict", "locked"] as const;
export const deleteResultList = ["deleted", "conflict", "locked"] as const;

const keySchema = z.string().min(1);

export const collectionSchema = z.discriminatedUnion("kind", [
	z.strictObject({ kind: z.enum(["repository", "project"]) }),
	z.strictObject({ kind: z.enum(["task", "execution"]), parent: keySchema }),
]);
export const recordFileSchema = z.discriminatedUnion("kind", [
	z.strictObject({
		kind: z.literal("repository"),
		key: keySchema,
		file: z.literal("record"),
	}),
	z.strictObject({
		kind: z.enum(["project", "task", "execution"]),
		key: keySchema,
		file: z.enum(fileList),
	}),
]);
export const stateFileSchema = z.strictObject({
	kind: z.literal("task"),
	key: keySchema,
	file: z.literal("state"),
});
export const upsertParamsSchema = z.strictObject({
	ifVersion: z.string().min(1),
});
export const deleteParamsSchema = z.strictObject({
	ifVersion: z.string().min(1),
});

export type Collection = z.infer<typeof collectionSchema>;
export type RecordFile = z.infer<typeof recordFileSchema>;
export type StateFile = z.infer<typeof stateFileSchema>;
export type UpsertParams = z.infer<typeof upsertParamsSchema>;
export type DeleteParams = z.infer<typeof deleteParamsSchema>;
export type Found = { text: string; version: string };
export type GetResult = Found | typeof notFound;
export type UpsertResult = (typeof upsertResultList)[number];
export type DeleteResult = (typeof deleteResultList)[number];

export interface Store {
	list(collection: Collection): Promise<string[]>;
	get(recordFile: RecordFile): Promise<GetResult>;
	upsert(
		recordFile: RecordFile,
		text: string,
		params: UpsertParams,
	): Promise<UpsertResult>;
	delete(stateFile: StateFile, params: DeleteParams): Promise<DeleteResult>;
	locate(recordFile: RecordFile): string;
}
