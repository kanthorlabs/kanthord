import { z } from "zod";
import type { Refusal } from "../error.ts";

const urlSchema = z.string().min(1);

export const refuseConnection = (url: string): Refusal => {
	const checkedUrl = z.parse(urlSchema, url);
	return {
		failure: {
			code: "error.store.connection.failed",
			message: "The store cannot be read.",
			detail: { store: checkedUrl },
		},
	};
};
