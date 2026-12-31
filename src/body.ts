import { randomUUID } from "node:crypto";
import { Lexer, type Token, Tokenizer, type Tokens } from "marked";
import { z } from "zod";

const textSchema = z.string();

const headingSchema = z.strictObject({
	section: z.string(),
	list: z.string(),
});

const listMark =
	// allow-regex: the list mark of an item, with the indent before it
	/^ *(?:[*+-]|[0-9]+[.)])/;

const checkboxList = ["[ ]", "[x]", "[X]"];

type Heading = z.infer<typeof headingSchema>;

type Part = "title" | "section" | "list";

export type SectionRead = {
	title: string;
	text: string;
	itemList: string[];
	partList: Part[];
};

type Place = {
	tokenList: Token[];
	heading: Token | undefined;
	next: Token | undefined;
};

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

const readItemList = (partList: Token[]) => {
	const [list, ...otherList] = partList;
	if (list?.type !== "list" || otherList.length > 0) return undefined;
	const textList = (list as Tokens.List).items.map(readItem);
	const keptList = textList.filter((text) => text !== undefined);
	return keptList.length === textList.length ? keptList : undefined;
};

const readText = (source: string, { tokenList, heading, next }: Place) => {
	if (heading === undefined) return "";
	const headList = tokenList.slice(0, tokenList.indexOf(heading) + 1);
	const tailList =
		next === undefined ? [] : tokenList.slice(tokenList.indexOf(next));
	return trimBlankLine(
		source.slice(
			joinRaw(headList).length,
			source.length - joinRaw(tailList).length,
		),
	);
};

const listAfter = (tokenList: Token[], heading: Token | undefined) =>
	heading === undefined ? [] : tokenList.slice(tokenList.indexOf(heading) + 1);

export const readSectionBody = (
	text: string,
	heading: Heading,
): SectionRead => {
	const checkedText = z.parse(textSchema, text);
	const checkedHeading = z.parse(headingSchema, heading);
	const source = checkedText.replaceAll("\r\n", "\n").replaceAll("\r", "\n");
	const tokenList = listToken(source);
	const partList = tokenList.filter(({ type }) => type !== "space");
	const titleList = partList.filter((token) => isHeading(token, 1));
	const [titleHeading] = titleList;
	const title = (titleHeading as Tokens.Heading | undefined)?.text ?? "";
	const { section, list } = checkedHeading;
	const sectionHeading = partList.find((part) => isSection(part, section));
	const listHeading = partList.find((part) => isSection(part, list));
	const [first, second] = partList;
	const isPlaced =
		first === titleHeading &&
		(sectionHeading === undefined || isSection(second, section));
	const isNamed = title !== "" && !title.includes("\n");
	const restList = listAfter(partList, sectionHeading);
	const next = restList.find((token) => isHeading(token, 2));
	const isOther = next !== undefined && !isSection(next, list);
	const itemList = readItemList(
		listAfter(partList, listHeading).filter((token) => !isHeading(token, 1)),
	);
	const wrongList: [boolean, Part][] = [
		[titleList.length !== 1, "title"],
		[sectionHeading === undefined, "section"],
		[!isPlaced || !isNamed, "title"],
		[restList[0] === next || isOther, "section"],
		[itemList === undefined, "list"],
	];
	const sectionText = readText(source, {
		tokenList,
		heading: sectionHeading,
		next,
	});
	return {
		partList: [
			...new Set(wrongList.filter(([isWrong]) => isWrong).map(([, p]) => p)),
		],
		title,
		text: sectionText,
		itemList: itemList ?? [],
	};
};
