import { z } from "zod";
import { hasControlCharacter, hasWhitespace, isSingleLine } from "../text.ts";

export const gitNameLengthLimit = 200;
export const gitEmailLengthMinimum = 3;
export const gitEmailLengthLimit = 254;
const gitEndCharacter = `.,:;"'\\`;
const gitRefusedCharacter = "<>";
const gitEmailSeparator = "@";

const lengthOf = (text: string): number => [...text].length;

const isGitText = (text: string): boolean =>
	isSingleLine(text) &&
	!hasControlCharacter(text) &&
	![...text].some((character) => gitRefusedCharacter.includes(character)) &&
	!gitEndCharacter.includes(text.charAt(0)) &&
	!gitEndCharacter.includes(text.charAt(text.length - 1));

const isGitName = (text: string): boolean =>
	lengthOf(text) >= 1 &&
	lengthOf(text) <= gitNameLengthLimit &&
	isGitText(text);

const emailPartCount = 2;

const isEmailPartList = (partList: string[]): boolean =>
	partList.length === emailPartCount && partList.every((part) => part !== "");

const isGitEmail = (text: string): boolean =>
	lengthOf(text) >= gitEmailLengthMinimum &&
	lengthOf(text) <= gitEmailLengthLimit &&
	isGitText(text) &&
	!hasWhitespace(text) &&
	isEmailPartList(text.split(gitEmailSeparator));

export const GitIdentity = z.strictObject({
	name: z.string().trim().refine(isGitName, { message: "malformed_git_name" }),
	email: z
		.string()
		.trim()
		.refine(isGitEmail, { message: "malformed_git_email" }),
});

export type GitIdentity = z.infer<typeof GitIdentity>;
