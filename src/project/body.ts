import { z } from "zod";
import { readSectionBody } from "../body.ts";

const textSchema = z.string();

const propertyByPart = {
	title: "title",
	section: "objective",
	list: "key_results",
} as const;

export type Body = {
	title: string;
	objective: string;
	key_results: string[];
};

type WrongProperty = { property: "title" | "objective" | "key_results" };

export const readBody = (text: string): Body | WrongProperty => {
	const checkedText = z.parse(textSchema, text);
	const read = readSectionBody(checkedText, {
		section: "Objective",
		list: "Key Results",
	});
	const [part] = read.partList;
	if (part !== undefined) return { property: propertyByPart[part] };
	const { title, text: objective, itemList: key_results } = read;
	return { title, objective, key_results };
};
