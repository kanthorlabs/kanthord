import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type {
	ExtensionContext,
	ToolResultEvent,
} from "@earendil-works/pi-coding-agent";
import {
	ErrorCode,
	redactSecret,
	SecretError,
	SecretKind,
	secretMatchListOf,
} from "@kanthord/contracts/src/v1/secret.ts";
import { guardResult, type OutputScanner, scanSecret } from "./secret-guard.ts";

interface FailureCase {
	name: string;
	scanner: OutputScanner;
}

const amazonText = `aws_key=AKIA${"IOSFODNN7EXAMPLE"}\n`;
const keptMark = "#kept";
const redactedText = "aws_key=redacted.secret.aws_access_key_id\n";
const longText = "QUJDRA==\n".repeat(2_000_000);
const scanLimit = 10_000;
const failure = { name: SecretError.name, message: ErrorCode.scanFailed };
const failedContent = [
	{ type: "text", text: `${ErrorCode.scanFailed} {"tool":"bash"}` },
];

const failedDetail = {
	code: ErrorCode.scanFailed,
	detail: { tool: "bash" },
};

const context = {
	cwd: "/work",
	signal: undefined,
} as unknown as ExtensionContext;

const bashResultOf = (text: string): ToolResultEvent => ({
	type: "tool_result",
	toolName: "bash",
	toolCallId: "toolu_1",
	input: { command: "cat key.txt" },
	content: [{ type: "text", text }],
	details: { truncation: { content: text } },
	structuredContent: { output: text, exit_code: 0 },
	isError: false,
});

const contractScanner: OutputScanner = {
	scan: async (textList) => textList.map(secretMatchListOf),
	redact: async (textList) => textList.map(redactSecret),
};

const throwing = async (): Promise<never> => {
	throw new Error("the scanner broke");
};

const failureCaseList: FailureCase[] = [
	{
		name: "a scanner that throws",
		scanner: { scan: throwing, redact: contractScanner.redact },
	},
	{
		name: "a redaction that throws",
		scanner: { scan: contractScanner.scan, redact: throwing },
	},
	{
		name: "a match left after the redaction",
		scanner: {
			scan: contractScanner.scan,
			redact: async (textList) => textList,
		},
	},
	{
		name: "a scan that answers for fewer texts than it got",
		scanner: {
			scan: async (textList) => textList.slice(1).map(secretMatchListOf),
			redact: contractScanner.redact,
		},
	},
	{
		name: "a scan after the redaction that answers for no text",
		scanner: {
			scan: async (textList) =>
				textList.every((text) => text.endsWith(keptMark))
					? []
					: textList.map(secretMatchListOf),
			redact: async (textList) => textList.map((text) => `${text}${keptMark}`),
		},
	},
];

describe("secret scan", () => {
	test("happy case: a scan within its limit returns each match", async () => {
		assert.deepEqual(await scanSecret(amazonText, { limit: scanLimit }), [
			{ kind: SecretKind.awsAccessKeyId, line: 1, start: 8, end: 28 },
		]);
	});

	test("edge case: a scan fails closed at its limit and on an abort", async () => {
		await assert.rejects(scanSecret(longText, { limit: 1 }), failure);
		const controller = new AbortController();
		const aborted = assert.rejects(
			scanSecret(longText, { limit: scanLimit, signal: controller.signal }),
			failure,
		);
		controller.abort();
		await aborted;
		await assert.rejects(
			scanSecret(amazonText, { limit: scanLimit, signal: AbortSignal.abort() }),
			failure,
		);
	});
});

describe("secret guard on a tool result", () => {
	test("happy case: the guard redacts the content, the details and the structured content", async () => {
		assert.deepEqual(
			await guardResult(bashResultOf(amazonText), context, {
				scanner: contractScanner,
			}),
			{
				content: [{ type: "text", text: redactedText }],
				details: { truncation: { content: redactedText } },
				structuredContent: { output: redactedText, exit_code: 0 },
			},
		);
	});

	test("edge case: a scanner that throws, a redaction that throws, a match left after the redaction and a scan that answers for fewer texts fail closed", async () => {
		for (const item of failureCaseList) {
			const result = await guardResult(bashResultOf(amazonText), context, {
				scanner: item.scanner,
			});
			assert.deepEqual(
				result,
				{ content: failedContent, details: failedDetail, isError: true },
				item.name,
			);
		}
	});
});
