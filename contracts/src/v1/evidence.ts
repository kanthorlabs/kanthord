import { z } from "zod";
import { hasControlCharacter, isSingleLine } from "../text.ts";
import { idOf } from "./id.ts";
import { fileDirectory, fileDirectoryOf } from "./layout.ts";
import { asLine, type ReasonOf, trimmed, withReason } from "./reason.ts";
import type { RecordDefinition } from "./record.ts";
import { SectionText } from "./section.ts";
import { hasCredential, hasScheme, isWebUrl } from "./url.ts";

const executionTable = "execution";
const filePartCount = 4;
const lastExitCode = 255;

const webLinkReasonOf: ReasonOf = (text) => {
	if (!isWebUrl(text)) {
		return "malformed_pattern";
	}
	return hasCredential(text) ? "credential_in_url" : undefined;
};

const fileLinkReasonOf: ReasonOf = (text) => {
	const partList = text.split("/");
	if (hasControlCharacter(text) || !isSingleLine(text)) {
		return "malformed_pattern";
	}
	const isOutside =
		partList[0] !== executionTable ||
		partList[2] !== fileDirectory ||
		partList.length < filePartCount ||
		partList.some((part) => part === "." || part === "..");
	if (isOutside) {
		return "outside_file_directory";
	}
	return partList.includes("") ? "malformed_pattern" : undefined;
};

const linkReasonOf: ReasonOf = (text) =>
	hasScheme(text) ? webLinkReasonOf(text) : fileLinkReasonOf(text);

const Link = withReason(trimmed(), linkReasonOf);

const Verification = z.strictObject({
	command: asLine(trimmed().min(1)),
	exit_code: z.int().min(0).max(lastExitCode),
	duration_ms: z.int().min(0),
});

export const Evidence = z
	.strictObject({
		id: idOf("evidence"),
		execution_id: idOf("execution"),
		name: asLine(trimmed().min(1).max(200)),
		link: Link.optional(),
		verification: Verification.optional(),
		content: SectionText.nullable(),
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
			hasScheme(evidence.link) ||
			evidence.link.startsWith(`${fileDirectoryOf(evidence.execution_id)}/`),
		{ message: "outside_execution_directory", path: ["link"] },
	);
export type Evidence = z.infer<typeof Evidence>;

export const evidenceDefinition: RecordDefinition<Evidence> = {
	entity: "evidence",
	schema: Evidence,
	sectionList: ["content"],
};
