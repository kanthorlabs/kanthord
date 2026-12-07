export const digit = "0123456789";
export const lowerLetter = "abcdefghijklmnopqrstuvwxyz";
export const upperLetter = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
export const letter = `${lowerLetter}${upperLetter}`;

export const isEvery = (text: string, allowed: string): boolean =>
	[...text].every((character) => allowed.includes(character));

export const hasWhitespace = (text: string): boolean =>
	[...text].some((character) => character.trim() === "");

export const isSingleLine = (text: string): boolean => !text.includes("\n");

export const isSnakeCase = (text: string): boolean =>
	lowerLetter.includes(text.charAt(0)) &&
	text
		.split("_")
		.every((part) => part !== "" && isEvery(part, `${lowerLetter}${digit}`));
