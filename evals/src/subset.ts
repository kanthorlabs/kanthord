import { createHash } from "node:crypto";
import { z } from "zod";
import type { DeepsweTaskFile } from "./deepswe.ts";

export interface DrawParams {
	seed: string;
	count: number;
}

interface Placed {
	id: string;
	hash: string;
	key: number;
}

const DrawInput = z.object({
	seed: z.string().min(1),
	count: z.int().positive(),
});

const hashOf = (seed: string, id: string): string =>
	createHash("sha256").update(`${seed}:${id}`).digest("hex");

const byText = (first: string, second: string): number =>
	first < second ? -1 : Number(first > second);

const placedListOf = (idList: string[], seed: string): Placed[] =>
	idList
		.map((id) => ({ id, hash: hashOf(seed, id) }))
		.sort((first, second) => byText(first.hash, second.hash))
		.map((item, position, list) => ({
			...item,
			key: (position + 0.5) / list.length,
		}));

export const drawSubset = (
	fileList: DeepsweTaskFile[],
	params: DrawParams,
): string[] => {
	const input = DrawInput.parse(params);
	const idListByLanguage = new Map<string, string[]>();
	for (const file of z.array(z.custom<DeepsweTaskFile>()).parse(fileList)) {
		const language = file.task.metadata.language;
		idListByLanguage.set(language, [
			...(idListByLanguage.get(language) ?? []),
			file.task.metadata.task_id,
		]);
	}
	return [...idListByLanguage.values()]
		.flatMap((idList) => placedListOf(idList, input.seed))
		.sort(
			(first, second) =>
				first.key - second.key || byText(first.hash, second.hash),
		)
		.slice(0, input.count)
		.map((item) => item.id);
};
