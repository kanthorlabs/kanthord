import { createReadStream } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import {
	type LlmMeasurement,
	Measurement,
	type ToolMeasurement,
} from "@kanthord/contracts/src/v1/execution.ts";
import {
	CompactionEndLine,
	EventType,
	type EventUsage,
	ToolExecutionEndLine,
	TurnEndLine,
	UsageEntryLine,
} from "@kanthord/contracts/src/v1/output.ts";
import { z } from "zod";

type Usage = z.infer<typeof EventUsage>;

interface LineCount {
	usage: Usage | undefined;
	turn: number;
	call: number;
	failed: number;
	refused: number;
}

const executionDirectory = "execution";
const eventFile = "event.jsonl";
const refusedTool = "read";
const refusedPrefix = "error.secret.read.refused ";
const costDigitCount = 6;

const countedTypeList: string[] = [
	EventType.turnEnd,
	EventType.toolExecutionEnd,
	EventType.entryAppended,
	EventType.compactionEnd,
];

const noCount: LineCount = {
	usage: undefined,
	turn: 0,
	call: 0,
	failed: 0,
	refused: 0,
};

const turnCountOf = (value: unknown): LineCount | undefined => {
	const line = TurnEndLine.safeParse(value);
	return line.success
		? { ...noCount, usage: line.data.message.usage, turn: 1 }
		: undefined;
};

const toolCountOf = (value: unknown): LineCount | undefined => {
	const parsed = ToolExecutionEndLine.safeParse(value);
	if (!parsed.success) {
		return undefined;
	}
	const line = parsed.data;
	const isRefused =
		line.isError &&
		line.toolName === refusedTool &&
		(line.result.content[0]?.text ?? "").startsWith(refusedPrefix);
	return {
		...noCount,
		usage: line.result.usage,
		call: 1,
		failed: line.isError && !isRefused ? 1 : 0,
		refused: isRefused ? 1 : 0,
	};
};

const entryCountOf = (value: unknown): LineCount | undefined => {
	const line = UsageEntryLine.safeParse(value);
	return line.success
		? { ...noCount, usage: line.data.entry.usage }
		: undefined;
};

const compactionCountOf = (value: unknown): LineCount | undefined => {
	const line = CompactionEndLine.safeParse(value);
	return line.success
		? { ...noCount, usage: line.data.result?.usage }
		: undefined;
};

const countByType: Record<string, (value: unknown) => LineCount | undefined> = {
	[EventType.turnEnd]: turnCountOf,
	[EventType.toolExecutionEnd]: toolCountOf,
	[EventType.entryAppended]: entryCountOf,
	[EventType.compactionEnd]: compactionCountOf,
};

const parsedOf = (line: string): unknown => {
	try {
		return JSON.parse(line);
	} catch {
		return undefined;
	}
};

const typeOf = (value: unknown): string =>
	typeof value === "object" &&
	value !== null &&
	"type" in value &&
	typeof value.type === "string"
		? value.type
		: "";

const lineCountOf = (line: string): LineCount | undefined => {
	if (!countedTypeList.some((type) => line.includes(type))) {
		return undefined;
	}
	const value = parsedOf(line);
	const count = Object.hasOwn(countByType, typeOf(value))
		? countByType[typeOf(value)]
		: undefined;
	return count?.(value);
};

const costOf = (count: LineCount | undefined): number =>
	count?.usage?.cost.total ?? 0;

export const lineCostOf = (line: string): number =>
	costOf(lineCountOf(z.parse(z.string(), line)));

export const eventPathOf = (directory: string, executionId: string): string =>
	join(
		z.parse(z.string(), directory),
		executionDirectory,
		z.parse(z.string(), executionId),
		eventFile,
	);

const roundedOf = (cost: number): number =>
	Number(cost.toFixed(costDigitCount));

export const roundedMeasurementOf = (
	value: Measurement | undefined,
): Measurement | undefined => {
	const measurement = z.parse(Measurement.optional(), value);
	return measurement?.llm === undefined
		? measurement
		: {
				...measurement,
				llm: { ...measurement.llm, cost: roundedOf(measurement.llm.cost) },
			};
};

interface Sum {
	llm: LlmMeasurement;
	tool: ToolMeasurement;
}

const emptySum = (): Sum => ({
	llm: {
		input: 0,
		output: 0,
		cache_read: 0,
		cache_write: 0,
		cost: 0,
		turn: 0,
	},
	tool: { call: 0, failed: 0, refused: 0 },
});

const addCount = (sum: Sum, value: LineCount | undefined): void => {
	const count = value ?? noCount;
	const usage = count.usage;
	sum.llm.input += usage?.input ?? 0;
	sum.llm.output += usage?.output ?? 0;
	sum.llm.cache_read += usage?.cacheRead ?? 0;
	sum.llm.cache_write += usage?.cacheWrite ?? 0;
	sum.llm.cost += costOf(count);
	sum.llm.turn += count.turn;
	sum.tool.call += count.call;
	sum.tool.failed += count.failed;
	sum.tool.refused += count.refused;
};

const sumOf = async (path: string): Promise<Measurement> => {
	const sum = emptySum();
	const lineList = createInterface({
		input: createReadStream(path, { encoding: "utf8" }),
		crlfDelay: Number.POSITIVE_INFINITY,
	});
	for await (const line of lineList) {
		addCount(sum, lineCountOf(line));
	}
	return z.parse(Measurement, {
		llm: { ...sum.llm, cost: roundedOf(sum.llm.cost) },
		tool: sum.tool,
	});
};

export const measurementOf = async (
	path: string,
): Promise<Measurement | undefined> => {
	try {
		return await sumOf(z.parse(z.string(), path));
	} catch {
		return undefined;
	}
};
