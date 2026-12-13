import { constants } from "node:fs";
import { access } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Text } from "@kanthord/contracts/src/text.ts";
import { z } from "zod";

const unicodeSpaceSet = new Set([
	"\u00a0",
	"\u2000",
	"\u2001",
	"\u2002",
	"\u2003",
	"\u2004",
	"\u2005",
	"\u2006",
	"\u2007",
	"\u2008",
	"\u2009",
	"\u200a",
	"\u202f",
	"\u205f",
	"\u3000",
]);
const space = " ";
const narrowSpace = "\u202f";
const atPrefix = "@";
const home = "~";
const homePrefix = "~/";
const fileUrlPrefix = "file://";
const meridiemList = ["AM.", "PM."];
const straightQuote = "'";
const curlyQuote = "\u2019";

const normalizedOf = (path: string): string => {
	const spaced = [...path]
		.map((character) => (unicodeSpaceSet.has(character) ? space : character))
		.join("");
	const bare = spaced.startsWith(atPrefix) ? spaced.slice(1) : spaced;
	if (bare === home) {
		return homedir();
	}
	if (bare.startsWith(homePrefix)) {
		return join(homedir(), bare.slice(homePrefix.length));
	}
	return bare.startsWith(fileUrlPrefix) ? fileURLToPath(bare) : bare;
};

const separatorOf = (part: string): string =>
	meridiemList.includes(part.slice(0, 3).toUpperCase()) ? narrowSpace : space;

const meridiemPathOf = (path: string): string =>
	path
		.split(space)
		.map((part, position) =>
			position === 0 ? part : `${separatorOf(part)}${part}`,
		)
		.join("");

const curlyPathOf = (path: string): string =>
	path.replaceAll(straightQuote, curlyQuote);

const nameListOf = (path: string): string[] => {
	const decomposed = path.normalize("NFD");
	return [
		path,
		meridiemPathOf(path),
		decomposed,
		curlyPathOf(path),
		curlyPathOf(decomposed),
	];
};

const isPresent = (path: string): Promise<boolean> =>
	access(path, constants.F_OK).then(
		() => true,
		() => false,
	);

export const readPathOf = async (
	path: string,
	directory: string,
): Promise<string | undefined> => {
	const base = z.parse(Text, directory);
	const target = normalizedOf(z.parse(Text, path));
	for (const name of nameListOf(resolve(base, target))) {
		if (await isPresent(name)) {
			return name;
		}
	}
	return undefined;
};
