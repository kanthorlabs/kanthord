import { z } from "zod";

export const kindList = ["repository", "project"] as const;
export const fileList = ["record", "state"] as const;
export const absent = "absent";
export const notFound = "not_found";
export const upsertResultList = ["written", "conflict", "locked"] as const;

export const kindSchema = z.enum(kindList);
export const recordFileSchema = z.strictObject({
	kind: kindSchema,
	key: z.string().min(1),
	file: z.enum(fileList),
});
export const upsertParamsSchema = z.strictObject({
	ifVersion: z.string().min(1),
});

export type Kind = z.infer<typeof kindSchema>;
export type RecordFile = z.infer<typeof recordFileSchema>;
export type UpsertParams = z.infer<typeof upsertParamsSchema>;
export type Found = { text: string; version: string };
export type GetResult = Found | typeof notFound;
export type UpsertResult = (typeof upsertResultList)[number];

export interface Store {
	list(kind: Kind): Promise<string[]>;
	get(recordFile: RecordFile): Promise<GetResult>;
	upsert(
		recordFile: RecordFile,
		text: string,
		params: UpsertParams,
	): Promise<UpsertResult>;
	locate(recordFile: RecordFile): string;
}
