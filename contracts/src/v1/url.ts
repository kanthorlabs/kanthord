import { z } from "zod";
import { hasControlCharacter, hasWhitespace, Text } from "../text.ts";
import { type ReasonOf, reasonIssueListOf, trimmed } from "./reason.ts";

const webPrefixList = ["http://", "https://"];
const objectPrefixList = ["s3://", "r2://"];
const keyEndList = ["?", "#"];
const authoritySeparator = "://";
const authorityEndList = ["/", "?", "#"];

export const authorityOf = (text: string): string => {
	const input = z.parse(Text, text);
	const rest = input.slice(
		input.indexOf(authoritySeparator) + authoritySeparator.length,
	);
	const endList = authorityEndList
		.map((end) => rest.indexOf(end))
		.filter((position) => position !== -1);
	return rest.slice(0, Math.min(rest.length, ...endList));
};

const isUrlOf = (prefixList: string[], text: string): boolean =>
	prefixList.some((prefix) => text.startsWith(prefix)) &&
	!hasWhitespace(text) &&
	!hasControlCharacter(text) &&
	!text.includes("\\") &&
	authorityOf(text) !== "" &&
	URL.canParse(text);

const keyOf = (text: string): string => {
	const rest = text.slice(
		text.indexOf(authoritySeparator) +
			authoritySeparator.length +
			authorityOf(text).length,
	);
	const endList = keyEndList
		.map((end) => rest.indexOf(end))
		.filter((position) => position !== -1);
	return rest.slice(1, Math.min(rest.length, ...endList));
};

export const isWebUrl = (text: string): boolean =>
	isUrlOf(webPrefixList, z.parse(Text, text));

export const isObjectUrl = (text: string): boolean => {
	const input = z.parse(Text, text);
	return isUrlOf(objectPrefixList, input) && keyOf(input) !== "";
};

const hasParsedCredential = (text: string): boolean => {
	const url = URL.parse(text);
	return url !== null && (url.username !== "" || url.password !== "");
};

export const hasCredential = (text: string): boolean => {
	const input = z.parse(Text, text);
	return authorityOf(input).includes("@") || hasParsedCredential(input);
};

export const webUrlReasonOf: ReasonOf = (text) => {
	const input = z.parse(Text, text);
	if (!isWebUrl(input)) {
		return "not_web_url";
	}
	return hasCredential(input) ? "credential_in_url" : undefined;
};

export const WebUrl = trimmed().check((context) => {
	context.issues.push(
		...reasonIssueListOf(context.value, webUrlReasonOf(context.value)),
	);
});
