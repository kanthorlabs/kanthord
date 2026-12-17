import { describe, test } from "node:test";
import {
	accept,
	acceptEach,
	editExecution,
	endLine,
	listOf,
	refuseEach,
	validateAfter,
} from "./support/contract.ts";

const exampleList = [
	"available",
	"blocked",
	"completed",
	"message",
	"retried",
	"several",
];

const llmBlock = [
	"  llm:",
	"    input: 1250",
	"    output: 250",
	"    cache_read: 6400",
	"    cache_write: 3400",
	"    cost: 0.02217",
	"    turn: 3",
	"",
].join("\n");

const toolBlock = [
	"  tool:",
	"    call: 5",
	"    failed: 1",
	"    refused: 1",
	"",
].join("\n");

const correctionBlock = [
	"  correction:",
	"    output: 0",
	"    state: 0",
	"",
].join("\n");

const measurementBlock = `measurement:\n${llmBlock}${toolBlock}${correctionBlock}`;
const measurementReason = (reason: string, path: string): RegExp =>
	new RegExp(
		`execution\\/execution_\\w+\\/record\\.md: error\\.execution\\.measurement\\.${reason} \\{"path":"${path.replaceAll(".", "\\.")}"`,
	);

const editMeasurement = (from: string, to: string) =>
	editExecution(measurementBlock, measurementBlock.replace(from, to));

describe("validate the measurement of an execution", {
	concurrency: true,
}, () => {
	test("happy case: accepts each example, and the completed one holds a measurement with each group", async () => {
		for (const example of exampleList) {
			accept(await validateAfter(example, []));
		}
		accept(
			await validateAfter(
				"completed",
				editExecution(measurementBlock, measurementBlock),
			),
		);
	});

	test("edge case: accepts a measurement with one group or none, and a count of 0", async () => {
		await acceptEach("completed", [
			{
				name: "no measurement",
				change: editExecution(measurementBlock, ""),
			},
			{
				name: "the group llm alone",
				change: editExecution(measurementBlock, `measurement:\n${llmBlock}`),
			},
			{
				name: "the group tool alone",
				change: editExecution(measurementBlock, `measurement:\n${toolBlock}`),
			},
			{
				name: "a count of 0 and a cost of 0",
				change: listOf(
					editMeasurement("    input: 1250", "    input: 0"),
					editExecution("    cost: 0.02217", "    cost: 0"),
				),
			},
		]);
	});

	test("edge case: refuses a measurement that breaks its schema or comes before the end of its execution", async () => {
		await refuseEach("completed", [
			{
				name: "a measurement with no ended_at",
				change: editExecution(endLine, ""),
				reason: measurementReason("without_ended_at", "measurement"),
			},
			{
				name: "a failed and a refused call above the calls",
				change: editMeasurement("    call: 5", "    call: 1"),
				reason: measurementReason("more_than_call", "measurement.tool"),
			},
			...["-1", "1.5", "text", "''"].map((value) => ({
				name: `a count ${value}`,
				change: editMeasurement("    turn: 3", `    turn: ${value}`),
				reason: measurementReason(
					"(too_small|invalid_type|not_an_integer|empty)",
					"measurement.llm.turn",
				),
			})),
			{
				name: "a negative cost",
				change: editMeasurement("    cost: 0.02217", "    cost: -0.1"),
				reason: measurementReason("too_small", "measurement.llm.cost"),
			},
			{
				name: "a group with a missing key",
				change: editMeasurement("    refused: 1\n", ""),
				reason: measurementReason("missing", "measurement.tool.refused"),
			},
			{
				name: "an unknown group",
				change: editMeasurement("  tool:", "  time:\n    total: 1\n  tool:"),
				reason: measurementReason("unknown_key", "measurement"),
			},
			{
				name: "an unknown key",
				change: editMeasurement("    state: 0", "    state: 0\n    other: 0"),
				reason: measurementReason("unknown_key", "measurement.correction"),
			},
		]);
	});
});
