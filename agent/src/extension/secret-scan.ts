import { parentPort } from "node:worker_threads";
import {
	redactSecret,
	secretMatchListOf,
} from "@kanthord/contracts/src/v1/secret.ts";
import { z } from "zod";

const Request = z.strictObject({
	id: z.int().nonnegative(),
	task: z.enum(["scan", "redact"]),
	textList: z.array(z.string()),
});

const answer = (message: unknown): void => {
	const request = Request.parse(message);
	parentPort?.postMessage({
		id: request.id,
		result:
			request.task === "scan"
				? request.textList.map(secretMatchListOf)
				: request.textList.map(redactSecret),
	});
};

parentPort?.on("message", answer);
