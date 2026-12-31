import { z } from "zod";

const textSchema = z.string();

const objectSchema = z.record(z.string(), z.unknown());

const parseJson = (text: string): unknown => {
	try {
		return JSON.parse(text);
	} catch {
		return undefined;
	}
};

export const readJsonObject = (text: string): unknown => {
	const checkedText = z.parse(textSchema, text);
	const value = parseJson(checkedText);
	return objectSchema.safeParse(value).success ? value : undefined;
};
