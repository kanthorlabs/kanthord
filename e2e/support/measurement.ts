import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import type { ClientSetup } from "./client.ts";

export type Group = Record<string, number>;
export type Measurement = Record<string, Group>;

export interface Price {
	input: number;
	output: number;
	cacheRead: number;
	cacheWrite: number;
}

export interface TurnUsage {
	input: number;
	output: number;
	cacheRead: number;
	cacheWrite: number;
}

const measurementLine = "measurement:";
const groupIndent = "  ";
const keyIndent = "    ";
const millionToken = 1_000_000;
const costDigitCount = 6;

export const sonnetPrice: Price = {
	input: 3,
	output: 15,
	cacheRead: 0.3,
	cacheWrite: 3.75,
};

const frontmatterOf = (record: string): string[] =>
	record.split("\n---\n")[0]?.split("\n") ?? [];

export const measurementOf = (record: string): Measurement | undefined => {
	const lineList = frontmatterOf(record);
	const start = lineList.indexOf(measurementLine);
	if (start === -1) {
		return undefined;
	}
	const measurement: Measurement = {};
	let group: Group = {};
	for (const line of lineList.slice(start + 1)) {
		if (!line.startsWith(groupIndent)) {
			break;
		}
		const [key = "", value = ""] = line.trim().split(": ");
		if (!line.startsWith(keyIndent)) {
			group = {};
			measurement[key.slice(0, -1)] = group;
			continue;
		}
		group[key] = z.coerce.number().parse(value);
	}
	return measurement;
};

export const costOf = (usageList: TurnUsage[], price: Price): number =>
	Number(
		usageList
			.reduce(
				(sum, usage) =>
					sum +
					(usage.input * price.input +
						usage.output * price.output +
						usage.cacheRead * price.cacheRead +
						usage.cacheWrite * price.cacheWrite) /
						millionToken,
				0,
			)
			.toFixed(costDigitCount),
	);

export const sumOf = (usageList: TurnUsage[]): TurnUsage =>
	usageList.reduce(
		(sum, usage) => ({
			input: sum.input + usage.input,
			output: sum.output + usage.output,
			cacheRead: sum.cacheRead + usage.cacheRead,
			cacheWrite: sum.cacheWrite + usage.cacheWrite,
		}),
		{ input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
	);

export const llmOf = (usageList: TurnUsage[], price: Price): Group => {
	const sum = sumOf(usageList);
	return {
		input: sum.input,
		output: sum.output,
		cache_read: sum.cacheRead,
		cache_write: sum.cacheWrite,
		cost: costOf(usageList, price),
		turn: usageList.length,
	};
};

export const editConfig = (
	setup: ClientSetup,
	llm: Record<string, unknown>,
): void => {
	const config = JSON.parse(readFileSync(setup.config, "utf8"));
	writeFileSync(
		setup.config,
		JSON.stringify({ ...config, llm: { ...config.llm, ...llm } }, null, "\t"),
	);
};

export const expireClientLock = (setup: ClientSetup): void => {
	const owner = join(setup.client, ".lock", "owner.json");
	const draft = `${owner}.test`;
	writeFileSync(
		draft,
		JSON.stringify({
			...JSON.parse(readFileSync(owner, "utf8")),
			visible_at: Date.now() - 1000,
		}),
	);
	renameSync(draft, owner);
};
