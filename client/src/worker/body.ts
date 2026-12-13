import { toLine } from "@kanthord/contracts/src/text.ts";
import {
	type CoderOutput,
	CoderOutputValue,
	type Decision,
	Door,
	decisionListOf,
} from "@kanthord/contracts/src/v1/output.ts";
import { redactSecret } from "@kanthord/contracts/src/v1/secret.ts";
import { z } from "zod";
import { PR_BODY_LIMIT } from "../constant.ts";

const BodyParams = z.object({
	output: CoderOutputValue,
	verification: z.array(z.string()),
	taskId: z.string(),
	executionId: z.string(),
});
export type BodyParams = z.infer<typeof BodyParams>;

const noneLine = "None";
const summaryHead = "## Summary\n\n";
const cutLine =
	'The summary is cut here. The whole output is in the evidence "Agent output".';
const paragraphSeparator = "\n\n";
const entityStart = "&";
const entityEnd = ";";
const doorOrder: Door[] = [Door.oneWay, Door.twoWay];

const escapeHtml = (text: string): string =>
	text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const safeTextOf = (text: string): string => escapeHtml(redactSecret(text));

const isHighSurrogate = (text: string): boolean => {
	const code = text.charCodeAt(text.length - 1);
	return code >= 0xd800 && code <= 0xdbff;
};

const cutOf = (text: string, length: number): string => {
	const cut = text.slice(0, Math.max(length, 0));
	const whole =
		cut.lastIndexOf(entityStart) > cut.lastIndexOf(entityEnd)
			? cut.slice(0, cut.lastIndexOf(entityStart))
			: cut;
	return isHighSurrogate(whole) ? whole.slice(0, -1) : whole;
};

const byDoor = (left: Decision, right: Decision): number =>
	doorOrder.indexOf(left.door) - doorOrder.indexOf(right.door);

const decisionLineListOf = (output: CoderOutput): string[] => {
	const lineList = decisionListOf(output.decision ?? "")
		.toSorted(byDoor)
		.map(
			(decision) => `- ${decision.door}: ${toLine(safeTextOf(decision.text))}`,
		);
	return lineList.length === 0 ? [noneLine] : lineList;
};

const testingLineListOf = (verification: string[]): string[] =>
	verification.length === 0
		? [noneLine]
		: verification.map((command) => `- ${toLine(safeTextOf(command))}: passed`);

const summaryOf = (output: CoderOutput, length: number): string => {
	const summary = safeTextOf(output.summary.trim());
	if (summary.length <= length) {
		return summary;
	}
	const cut = cutOf(
		summary,
		length - cutLine.length - paragraphSeparator.length,
	).trimEnd();
	return `${cut}${paragraphSeparator}${cutLine}`;
};

export const prBodyOf = (input: BodyParams): string => {
	z.parse(BodyParams, input);
	const params = input;
	const rest = [
		"",
		"## Decisions",
		"",
		...decisionLineListOf(params.output),
		"",
		"## Testing",
		"",
		...testingLineListOf(params.verification),
		"",
		`KanthorD task ${params.taskId}, execution ${params.executionId}.`,
		"",
	].join("\n");
	const summary = summaryOf(
		params.output,
		PR_BODY_LIMIT - summaryHead.length - rest.length - 1,
	);
	return redactSecret(`${summaryHead}${summary}\n${rest}`);
};
