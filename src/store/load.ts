import { readFile } from "node:fs/promises";
import { z } from "zod";
import { notFound } from "./store.ts";

const pathSchema = z.string().min(1);

export const load = async (path: string): Promise<string> => {
	const location = z.parse(pathSchema, path);
	return readFile(location, "utf8").catch((error) => {
		if (error.code !== "ENOENT") throw error;
		return notFound;
	});
};
