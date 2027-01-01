import { z } from "zod";

export const textSchema = z.string();

export const textListSchema = z.array(textSchema);

export const textByNameSchema = z.record(textSchema, textSchema);

export const placeSchema = z.object({ path: textSchema, id: textSchema });

export const resultSchema = z.object({
	status: z.number().nullable(),
	stdout: textSchema,
	stderr: textSchema,
});
