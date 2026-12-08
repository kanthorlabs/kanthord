import { readFileSync } from "node:fs";

export interface Sentence {
	place: string;
	text: string;
}

const fence = "```";
const letter = "abcdefghijklmnopqrstuvwxyz";
const minimumWordCount = 4;
const signalWordSet = new Set([
	"always",
	"both",
	"cannot",
	"each",
	"every",
	"exactly",
	"last",
	"least",
	"most",
	"must",
	"never",
	"nothing",
	"once",
	"only",
	"order",
	"same",
	"single",
	"unique",
]);

export const squeeze = (text: string): string =>
	text
		.split("\n")
		.join(" ")
		.split("\t")
		.join(" ")
		.split(" ")
		.filter((part) => part !== "")
		.join(" ");

const bareOf = (text: string): string => {
	const squeezed = squeeze(text);
	return squeezed.endsWith(".") ? squeezed.slice(0, -1) : squeezed;
};

const wordOf = (text: string): string =>
	[...text.toLowerCase()]
		.filter((character) => letter.includes(character))
		.join("");

const isClauseLike = (text: string): boolean => {
	const wordList = text.split(" ").map(wordOf);
	return (
		wordList.length >= minimumWordCount &&
		wordList.some((word) => signalWordSet.has(word))
	);
};

const unmark = (text: string): string =>
	text.startsWith("- ") || text.startsWith("> ") ? text.slice(2) : text;

const partListOf = (text: string): string[] =>
	text.startsWith("|") ? text.split("|") : [unmark(text)];

const unitListOf = (line: string): string[] => {
	const text = line.trim();
	if (text.startsWith("#")) {
		return [];
	}
	return partListOf(text)
		.flatMap((part) => part.split(". "))
		.map((part) => part.trim())
		.filter(isClauseLike);
};

export const sentenceListOf = (file: string, place: string): Sentence[] => {
	const lineList = readFileSync(file, "utf8").split("\n");
	const sentenceList: Sentence[] = [];
	let isFenced = false;
	for (const [position, line] of lineList.entries()) {
		const isFence = line.trim().startsWith(fence);
		if (isFence) {
			isFenced = !isFenced;
		}
		if (!(isFence || isFenced)) {
			sentenceList.push(
				...unitListOf(line).map((text) => ({
					place: `${place}:${position + 1}`,
					text,
				})),
			);
		}
	}
	return sentenceList;
};

export const isQuoted = (sentence: Sentence, quoteList: string[]): boolean => {
	const text = bareOf(sentence.text);
	return quoteList.some((quote) => {
		const bare = bareOf(quote);
		const isMostOf = bare.length * 2 >= text.length;
		return bare.includes(text) || (isMostOf && text.includes(bare));
	});
};
