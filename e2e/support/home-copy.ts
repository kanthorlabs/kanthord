import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { copyFolder, listPathBelow } from "./file.ts";
import { createHome } from "./home.ts";
import { textSchema } from "./schema.ts";

type Move = { from: string; to: string };

const toByteText = (text: string) => Buffer.from(text).toString("latin1");

const renamePath = async (file: string, { from, to }: Move) => {
	const text = await readFile(file, "latin1");
	const changed = text
		.replaceAll(toByteText(from), () => toByteText(to))
		.replaceAll(pathToFileURL(from).pathname, () => pathToFileURL(to).pathname);
	if (changed !== text) await writeFile(file, changed, "latin1");
};

export const copyHome = async (prepared: string) => {
	const checkedPrepared = z.parse(textSchema, prepared);
	const home = await createHome();
	await copyFolder(checkedPrepared, home.path);
	const move = { from: checkedPrepared, to: home.path };
	const fileList = await listPathBelow(home.path);
	await Promise.all(fileList.map((file) => renamePath(file, move)));
	return home;
};
