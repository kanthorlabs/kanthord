import { fromMarkdown } from "mdast-util-from-markdown";
import { z } from "zod";

type Node = ReturnType<typeof fromMarkdown>["children"][number];

const headingMark = "#";
const moveMark = "##";
const indentCharacter = " ";

const childListOf = (node: Node): Node[] =>
	"children" in node ? (node.children as Node[]) : [];

const markOffsetOf = (text: string, start: number): number | undefined => {
	let offset = start;
	while (text.charAt(offset) === indentCharacter) {
		offset += 1;
	}
	return text.charAt(offset) === headingMark ? offset : undefined;
};

const isMarked = (node: Node): boolean =>
	node.type === "heading" &&
	node.position?.start.line === node.position?.end.line;

const headingOffsetListOf = (text: string): number[] => {
	const offsetList: number[] = [];
	const stack: Node[] = [...fromMarkdown(text).children];
	for (let node = stack.pop(); node !== undefined; node = stack.pop()) {
		stack.push(...childListOf(node));
		const offset = isMarked(node)
			? markOffsetOf(text, node.position?.start.offset ?? 0)
			: undefined;
		if (offset !== undefined) {
			offsetList.push(offset);
		}
	}
	return offsetList.sort((first, second) => second - first);
};

export const moveHeading = (statement: string): string => {
	let text = z.parse(z.string(), statement);
	for (const offset of headingOffsetListOf(text)) {
		text = `${text.slice(0, offset)}${moveMark}${text.slice(offset)}`;
	}
	return text;
};
