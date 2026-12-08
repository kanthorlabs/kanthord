export const digit = "0123456789";
export const lowerLetter = "abcdefghijklmnopqrstuvwxyz";
export const upperLetter = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
export const letter = `${lowerLetter}${upperLetter}`;

export const isEvery = (text: string, allowed: string): boolean =>
	[...text].every((character) => allowed.includes(character));

export const hasWhitespace = (text: string): boolean =>
	[...text].some((character) => character.trim() === "");

const lineTerminator = "\n\r\u000b\u000c\u0085\u2028\u2029";
const lastControlCode = 31;
const deleteCode = 127;
const lastC1ControlCode = 159;

const isLineTerminator = (character: string): boolean =>
	lineTerminator.includes(character);

const isControl = (character: string): boolean => {
	const code = character.charCodeAt(0);
	return (
		(code <= lastControlCode ||
			(code >= deleteCode && code <= lastC1ControlCode)) &&
		!isLineTerminator(character)
	);
};

export const isSingleLine = (text: string): boolean =>
	![...text].some(isLineTerminator);

export const hasControlCharacter = (text: string): boolean =>
	[...text].some(isControl);

const escapeLength = 4;

const escapeOf = (character: string): string =>
	`\\u${character.charCodeAt(0).toString(16).padStart(escapeLength, "0")}`;

export const toLine = (text: string): string =>
	[...text]
		.map((character) =>
			isLineTerminator(character) || isControl(character)
				? escapeOf(character)
				: character,
		)
		.join("");

export const hasText = (text: string): boolean => text.trim() !== "";

export const toLineFeed = (text: string): string =>
	text.replaceAll("\r\n", "\n");

export const isSnakeCase = (text: string): boolean =>
	lowerLetter.includes(text.charAt(0)) &&
	text
		.split("_")
		.every((part) => part !== "" && isEvery(part, `${lowerLetter}${digit}`));
