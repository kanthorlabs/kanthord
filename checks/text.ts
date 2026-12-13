export const isDigit = (character: string): boolean =>
	character >= "0" && character <= "9";

export const isLower = (character: string): boolean =>
	character >= "a" && character <= "z";

export const isUpper = (character: string): boolean =>
	character >= "A" && character <= "Z";

export const digit = "0123456789";
export const lowerLetter = "abcdefghijklmnopqrstuvwxyz";

export const isEvery = (text: string, allowed: string): boolean =>
	[...text].every((character) => allowed.includes(character));

export const hasWhitespace = (text: string): boolean =>
	[...text].some((character) => character.trim() === "");

const lineTerminatorSet = new Set(["\n", "\r", "\u2028", "\u2029"]);

export const hasLineTerminator = (text: string): boolean =>
	[...text].some((character) => lineTerminatorSet.has(character));
