import { z } from "zod";

export const webUrlPattern = /^https?:\/\//;

export const WebUrl = z.url({
	protocol: /^https?$/,
	error: "The URL is not an http or https URL.",
});
