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

export type SectionBody = {
	title: string;
	text: string;
	itemList: string[];
};

type WrongPart = { part: "title" | "section" | "list" };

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

export const readSectionBody = (
	text: string,
	heading: Heading,
): SectionBody | WrongPart => {
	const checkedText = z.parse(textSchema, text);
	const checkedHeading = z.parse(headingSchema, heading);
	const source = checkedText.replaceAll("\r\n", "\n").replaceAll("\r", "\n");
	const tokenList = listToken(source);
	const partList = tokenList.filter(({ type }) => type !== "space");
	const titleList = partList.filter((token) => isHeading(token, 1));
	const [titleHeading] = titleList;
	if (titleHeading === undefined || titleList.length > 1) {
		return { part: "title" };
	}
	const [first, sectionHeading, ...restList] = partList;
	const { section, list } = checkedHeading;
	const hasSection = partList.some((part) => isSection(part, section));
	if (!hasSection) return { part: "section" };
	const title = (titleHeading as Tokens.Heading).text;
	const isTitled =
		first === titleHeading &&
		isSection(sectionHeading, section) &&
		title !== "" &&
		!title.includes("\n");
	if (sectionHeading === undefined || !isTitled) return { part: "title" };
	const end = restList.findIndex((token) => isHeading(token, 2));
	const itemHeading = restList[end];
	const isOther = itemHeading !== undefined && !isSection(itemHeading, list);
	if (isOther || end === 0 || restList.length === 0) {
		return { part: "section" };
	}
	if (itemHeading === undefined) return { part: "list" };
	const itemList = readItemList(restList.slice(end + 1));
	if (itemList === undefined) return { part: "list" };
	const headList = tokenList.slice(0, tokenList.indexOf(sectionHeading) + 1);
	const tailList = tokenList.slice(tokenList.indexOf(itemHeading));
	const sectionText = trimBlankLine(
		source.slice(
			joinRaw(headList).length,
			source.length - joinRaw(tailList).length,
		),
	);
	return { title, text: sectionText, itemList };
};
