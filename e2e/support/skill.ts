import { createHash } from "node:crypto";

export const writeSkill = (name: string) =>
	`---\nname: ${name}\n---\n\n# ${name}\n`;

export const hashSkill = (text: string) =>
	createHash("sha256").update(text).digest("hex").slice(0, 12);

export const writeResult = (...hashList: string[]) =>
	hashList.map((skill) => `${JSON.stringify({ skill })}\n`).join("");
