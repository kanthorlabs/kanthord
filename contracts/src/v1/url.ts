import { z } from "zod";
import { digit, isEvery, letter } from "../text.ts";

const webProtocolList = ["http:", "https:"];

export const hasScheme = (text: string): boolean => {
	const colon = text.indexOf(":");
	return (
		colon > 0 &&
		letter.includes(text.charAt(0)) &&
		isEvery(text.slice(0, colon), `${letter}${digit}+.-`)
	);
};

export const isWebUrl = (text: string): boolean =>
	URL.canParse(text) && webProtocolList.includes(new URL(text).protocol);

export const WebUrl = z.string().refine(isWebUrl, "not_web_url");
