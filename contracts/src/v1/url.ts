import { z } from "zod";
import {
	digit,
	hasControlCharacter,
	hasWhitespace,
	isEvery,
	letter,
} from "../text.ts";
import { type ReasonOf, withReason } from "./reason.ts";

const webPrefixList = ["http://", "https://"];
const authoritySeparator = "://";
const authorityEndList = ["/", "?", "#"];

export const hasScheme = (text: string): boolean => {
	const colon = text.indexOf(":");
	return (
		colon > 0 &&
		letter.includes(text.charAt(0)) &&
		isEvery(text.slice(0, colon), `${letter}${digit}+.-`)
	);
};

export const authorityOf = (text: string): string => {
	const rest = text.slice(
		text.indexOf(authoritySeparator) + authoritySeparator.length,
	);
	const endList = authorityEndList
		.map((end) => rest.indexOf(end))
		.filter((position) => position !== -1);
	return rest.slice(0, Math.min(rest.length, ...endList));
};

export const isWebUrl = (text: string): boolean =>
	webPrefixList.some((prefix) => text.startsWith(prefix)) &&
	!hasWhitespace(text) &&
	!hasControlCharacter(text) &&
	!text.includes("\\") &&
	URL.canParse(text);

export const hasCredential = (text: string): boolean =>
	authorityOf(text).includes("@");

const webUrlReasonOf: ReasonOf = (text) => {
	if (!isWebUrl(text)) {
		return "not_web_url";
	}
	return hasCredential(text) ? "credential_in_url" : undefined;
};

export const WebUrl = withReason(z.string(), webUrlReasonOf);
