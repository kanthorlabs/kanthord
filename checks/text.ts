export const isDigit = (character: string): boolean =>
	character >= "0" && character <= "9";

export const isLower = (character: string): boolean =>
	character >= "a" && character <= "z";

export const isUpper = (character: string): boolean =>
	character >= "A" && character <= "Z";

export const isEvery = (
	text: string,
	isAllowed: (character: string) => boolean,
): boolean => [...text].every(isAllowed);

export const hasWhitespace = (text: string): boolean =>
	[...text].some((character) => character.trim() === "");

const lineTerminatorSet = new Set(["\n", "\r", "\u2028", "\u2029"]);

export const hasLineTerminator = (text: string): boolean =>
	[...text].some((character) => lineTerminatorSet.has(character));
