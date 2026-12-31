import { z } from "zod";
import { readSectionBody } from "../body.ts";
import { keySchema } from "../key.ts";

const textSchema = z.string();

const opening = "**";

const closing = "**: ";

const propertyByPart = {
	title: "title",
	section: "requirement",
	list: "criterion",
} as const;

export type TaskBody = {
	title: string;
	requirement: string;
	criterion: Map<string, string>;
};

export type BodyProperty = keyof TaskBody;

export type BodyRead = { propertyList: BodyProperty[]; content: TaskBody };

const readEntry = (item: string) => {
	const end = item.indexOf(closing, opening.length);
	if (!item.startsWith(opening) || end === -1) return undefined;
	const key = item.slice(opening.length, end);
	const text = item.slice(end + closing.length).trim();
	const isEntry = keySchema.safeParse(key).success && text !== "";
	return isEntry ? ([key, text] as const) : undefined;
};

const readCriterion = (itemList: string[]) => {
	const entryList = itemList.map(readEntry).filter((entry) => !!entry);
	const criterion = new Map(entryList);
	return criterion.size === itemList.length ? criterion : undefined;
};

export const readTaskBody = (text: string): BodyRead => {
	const checkedText = z.parse(textSchema, text);
	const read = readSectionBody(checkedText, {
		section: "Requirement",
		list: "Criterion",
	});
	const { title, text: requirement, itemList } = read;
	const criterion = readCriterion(itemList);
	const partList = read.partList.map((part) => propertyByPart[part]);
	const entryList: BodyProperty[] = criterion ? [] : ["criterion"];
	return {
		propertyList: [...new Set([...partList, ...entryList])],
		content: { title, requirement, criterion: criterion ?? new Map() },
	};
};
