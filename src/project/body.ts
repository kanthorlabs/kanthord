import { randomUUID } from "node:crypto";
import { Lexer, type Token, Tokenizer, type Tokens } from "marked";
import { z } from "zod";

const textSchema = z.string();

const listMark =
	// allow-regex: the list mark of an item, with the indent before it
	/^ *(?:[*+-]|[0-9]+[.)])/;

const checkboxList = ["[ ]", "[x]", "[X]"];

export type Body = {
	title: string;
	objective: string;
	key_results: string[];
};

type WrongPart = { property: "title" | "objective" | "key_results" };

class KeepingTokenizer extends Tokenizer {
	def(source: string) {
		const checkedSource = z.parse(textSchema, source);
		const token = super.def(checkedSource);
		return token && { ...token, tag: randomUUID() };
	}
}

const listToken = (source: string): Token[] =>
	new Lexer({ gfm: true, tokenizer: new KeepingTokenizer() }).lex(source);

const isHeading = (token: Token | undefined, depth: number) =>
	token?.type === "heading" && (token as Tokens.Heading).depth === depth;

const isSection = (token: Token | undefined, title: string) =>
	isHeading(token, 2) && (token as Tokens.Heading).text === title;

const joinRaw = (tokenList: Token[]) =>
	tokenList.map(({ raw }) => raw).join("");

const isFilled = (line: string) => line.trim() !== "";

const trimBlankLine = (text: string) => {
	const lineList = text.split("\n");
	const start = lineList.findIndex(isFilled);
	const end = lineList.findLastIndex(isFilled);
	return lineList.slice(start, end + 1).join("\n");
};

const isCheckbox = (text: string) =>
	checkboxList.some(
		(box) =>
			text === box || text.startsWith(`${box} `) || text.startsWith(`${box}\t`),
	);

const readItem = ({ raw, task, tokens: tokenList }: Tokens.ListItem) => {
	const line = raw.trimEnd();
	const text = line.replace(listMark, "").trim();
	const isRefused =
		line.includes("\n") ||
		text === "" ||
		task ||
		isCheckbox(text) ||
		tokenList.some(({ type }) => type === "list");
	return isRefused ? undefined : text;
};

const readKeyResult = (partList: Token[]) => {
	const [list, ...otherList] = partList;
	if (list?.type !== "list" || otherList.length > 0) return undefined;
	const textList = (list as Tokens.List).items.map(readItem);
	const keptList = textList.filter((text) => text !== undefined);
	return keptList.length === textList.length ? keptList : undefined;
};

export const readBody = (text: string): Body | WrongPart => {
	const checkedText = z.parse(textSchema, text);
	const source = checkedText.replaceAll("\r\n", "\n").replaceAll("\r", "\n");
	const tokenList = listToken(source);
	const partList = tokenList.filter(({ type }) => type !== "space");
	const titleList = partList.filter((token) => isHeading(token, 1));
	const [heading] = titleList;
	if (heading === undefined || titleList.length > 1) {
		return { property: "title" };
	}
	const [first, objectiveHeading, ...restList] = partList;
	const hasObjective = partList.some((part) => isSection(part, "Objective"));
	if (!hasObjective) return { property: "objective" };
	const title = (heading as Tokens.Heading).text;
	const isTitled =
		first === heading &&
		isSection(objectiveHeading, "Objective") &&
		title !== "" &&
		!title.includes("\n");
	if (objectiveHeading === undefined || !isTitled) return { property: "title" };
	const end = restList.findIndex((token) => isHeading(token, 2));
	const keyHeading = restList[end];
	const isOther =
		keyHeading !== undefined && !isSection(keyHeading, "Key Results");
	if (isOther || end === 0 || restList.length === 0) {
		return { property: "objective" };
	}
	if (keyHeading === undefined) return { property: "key_results" };
	const key_results = readKeyResult(restList.slice(end + 1));
	if (key_results === undefined) return { property: "key_results" };
	const headList = tokenList.slice(0, tokenList.indexOf(objectiveHeading) + 1);
	const tailList = tokenList.slice(tokenList.indexOf(keyHeading));
	const objective = trimBlankLine(
		source.slice(
			joinRaw(headList).length,
			source.length - joinRaw(tailList).length,
		),
	);
	return { title, objective, key_results };
};
