import { z } from "zod";
import { digit, isEvery, letter, lowerLetter } from "../text.ts";

const nameMaxLength = 63;
const prefixMaxLength = 253;
const alphanumeric = `${letter}${digit}`;

const isName = (text: string): boolean =>
	text.length >= 1 &&
	text.length <= nameMaxLength &&
	isEvery(text, `${alphanumeric}_.-`) &&
	alphanumeric.includes(text.charAt(0)) &&
	alphanumeric.includes(text.charAt(text.length - 1));

const isPrefixPart = (text: string): boolean =>
	text !== "" &&
	isEvery(text, `${lowerLetter}${digit}-`) &&
	!text.startsWith("-") &&
	!text.endsWith("-");

const isPrefix = (text: string): boolean =>
	text.length <= prefixMaxLength && text.split(".").every(isPrefixPart);

const isKey = (text: string): boolean => {
	const slash = text.indexOf("/");
	return slash === -1
		? isName(text)
		: isPrefix(text.slice(0, slash)) && isName(text.slice(slash + 1));
};

const isValue = (text: string): boolean => text === "" || isName(text);

export const LabelKey = z.string().refine(isKey, "malformed_key");

const LabelValue = z.string().trim().refine(isValue, "malformed_value");

export const Label = z.record(LabelKey, LabelValue);
export type Label = z.infer<typeof Label>;

export const Selector = Label;
export type Selector = z.infer<typeof Selector>;

export const matchSelector = (selector: Selector, label: Label): boolean => {
	const isValid =
		z.safeParse(Selector, selector).success &&
		z.safeParse(Label, label).success;
	return (
		isValid &&
		Object.entries(selector).every(
			([key, value]) => Object.hasOwn(label, key) && label[key] === value,
		)
	);
};
