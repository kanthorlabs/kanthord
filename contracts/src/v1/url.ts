import { hasControlCharacter, hasWhitespace } from "../text.ts";
import { type ReasonOf, trimmed, withReason } from "./reason.ts";

const webPrefixList = ["http://", "https://"];
const objectPrefixList = ["s3://", "r2://"];
const keyEndList = ["?", "#"];
const authoritySeparator = "://";
const authorityEndList = ["/", "?", "#"];

export const authorityOf = (text: string): string => {
	const rest = text.slice(
		text.indexOf(authoritySeparator) + authoritySeparator.length,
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

export const isWebUrl = (text: string): boolean => isUrlOf(webPrefixList, text);

export const isObjectUrl = (text: string): boolean =>
	isUrlOf(objectPrefixList, text) && keyOf(text) !== "";

const hasParsedCredential = (text: string): boolean => {
	const url = URL.parse(text);
	return url !== null && (url.username !== "" || url.password !== "");
};

export const hasCredential = (text: string): boolean =>
	authorityOf(text).includes("@") || hasParsedCredential(text);

export const webUrlReasonOf: ReasonOf = (text) => {
	if (!isWebUrl(text)) {
		return "not_web_url";
	}
	return hasCredential(text) ? "credential_in_url" : undefined;
};

export const WebUrl = withReason(trimmed(), webUrlReasonOf);
