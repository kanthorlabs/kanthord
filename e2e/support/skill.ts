import { createHash } from "node:crypto";
import { z } from "zod";
import { textListSchema, textSchema } from "./schema.ts";

export const writeSkill = (name: string) => {
	const checkedName = z.parse(textSchema, name);
	return `---\nname: ${checkedName}\n---\n\n# ${checkedName}\n`;
};

export const hashSkill = (text: string) => {
	const checkedText = z.parse(textSchema, text);
	return createHash("sha256").update(checkedText).digest("hex").slice(0, 12);
};

export const writeResult = (...hashList: string[]) => {
	const checkedHashList = z.parse(textListSchema, hashList);
	return checkedHashList
		.map((skill) => `${JSON.stringify({ skill })}\n`)
		.join("");
};
