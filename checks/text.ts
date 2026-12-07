export const digit = "0123456789";
export const lowerLetter = "abcdefghijklmnopqrstuvwxyz";
export const upperLetter = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export const isEvery = (text: string, allowed: string): boolean =>
	[...text].every((character) => allowed.includes(character));

export const hasWhitespace = (text: string): boolean =>
	[...text].some((character) => character.trim() === "");
