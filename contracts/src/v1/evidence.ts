import { z } from "zod";
import { hasControlCharacter, isSingleLine } from "../text.ts";
import { idOf } from "./id.ts";
import {
	fileDirectory,
	fileLinkOf,
	isFileLink,
	linkExecutionIdOf,
	partListOf,
} from "./layout.ts";
import { asLine, type ReasonOf, reasonIssueListOf, trimmed } from "./reason.ts";
import type { RecordDefinition } from "./record.ts";
import { LastSectionText } from "./section.ts";
import { hasCredential, isObjectUrl, isWebUrl } from "./url.ts";

const taskTable = "task";
const executionTable = "execution";
const filePartCount = 6;
const lastExitCode = 255;
const nullCharacter = "\u0000";

const remoteLinkReasonOf: ReasonOf = (text) => {
	if (!(isWebUrl(text) || isObjectUrl(text))) {
		return "malformed_pattern";
	}
	return hasCredential(text) ? "credential_in_url" : undefined;
};

const isPart = (part: string | undefined): part is string =>
	part !== undefined && !part.includes(nullCharacter);

const fileLinkReasonOf: ReasonOf = (text) => {
	const partList = partListOf(text).filter(isPart);
	if (
		partList.length !== partListOf(text).length ||
		hasControlCharacter(text) ||
		!isSingleLine(text)
	) {
		return "malformed_pattern";
	}
	const isOutside =
		partList[0] !== taskTable ||
		partList[2] !== executionTable ||
		partList[4] !== fileDirectory ||
		partList.length < filePartCount ||
		partList.some((part) => part === "." || part === "..");
	if (isOutside) {
		return "outside_file_directory";
	}
	return fileLinkOf(partList.join("/")) === text && !partList.includes("")
		? undefined
		: "malformed_pattern";
};

const linkReasonOf: ReasonOf = (text) =>
	isFileLink(text) ? fileLinkReasonOf(text) : remoteLinkReasonOf(text);

const Link = trimmed().check((context) => {
	context.issues.push(
		...reasonIssueListOf(context.value, linkReasonOf(context.value)),
	);
});

export const Verification = z.strictObject({
	command: asLine(trimmed().min(1)),
	exit_code: z.int().min(0).max(lastExitCode),
	duration_ms: z.int().min(0),
	round: z.int().min(0),
});

export const Evidence = z
	.strictObject({
		id: idOf("evidence"),
		execution_id: idOf("execution"),
		name: asLine(trimmed().min(1).max(200)),
		link: Link.optional(),
		verification: Verification.optional(),
		content: LastSectionText.nullable(),
	})
	.refine(
		(evidence) =>
			evidence.link !== undefined ||
			evidence.content !== null ||
			evidence.verification !== undefined,
		{ message: "missing_without_link", path: ["content"] },
	)
	.refine(
		(evidence) =>
			evidence.link === undefined ||
			!isFileLink(evidence.link) ||
			linkExecutionIdOf(evidence.link) === evidence.execution_id,
		{ message: "outside_execution_directory", path: ["link"] },
	);
export type Evidence = z.infer<typeof Evidence>;

export const evidenceDefinition: RecordDefinition<Evidence> = {
	entity: "evidence",
	schema: Evidence,
	sectionList: ["content"],
};
