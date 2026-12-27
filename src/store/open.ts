import { z } from "zod";
import { FileStore } from "./file-store.ts";
import type { Store } from "./store.ts";

const urlSchema = z.string().min(1);

export const open = (url: string): Store => {
	const address = z.parse(urlSchema, url);
	return new FileStore(address);
};
