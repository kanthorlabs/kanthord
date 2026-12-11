import { readdirSync, readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { stopLimitSecond } from "@kanthord/contracts/src/v1/agent.ts";
import { sessionEntry } from "./entry.ts";

const processDirectory = "/proc";
const argumentSeparator = "\0";
const stateMarker = ") ";
const endedStateList = ["Z", "X"];
const goneState = "X";
const waitStep = 50;
const millisecondPerSecond = 1000;

const textOf = (path: string): string => {
	try {
		return readFileSync(path, "utf8");
	} catch {
		return "";
	}
};

const isSessionEntry = (id: string): boolean =>
	Number.isInteger(Number(id)) &&
	textOf(`${processDirectory}/${id}/cmdline`).split(argumentSeparator)[1] ===
		sessionEntry;

const stateOf = (id: number): string => {
	const stat = textOf(`${processDirectory}/${id}/stat`);
	return stat === ""
		? goneState
		: stat.charAt(stat.lastIndexOf(stateMarker) + stateMarker.length);
};

const isAlive = (id: number): boolean => !endedStateList.includes(stateOf(id));

const signal = (id: number, name: NodeJS.Signals): void => {
	try {
		process.kill(id, name);
	} catch {
		return;
	}
};

const endSession = async (): Promise<void> => {
	const idList = readdirSync(processDirectory)
		.filter(isSessionEntry)
		.map(Number);
	for (const id of idList) {
		signal(id, "SIGTERM");
	}
	const start = Date.now();
	while (
		idList.some(isAlive) &&
		Date.now() - start < stopLimitSecond * millisecondPerSecond
	) {
		await sleep(waitStep);
	}
	for (const id of idList.filter(isAlive)) {
		signal(id, "SIGKILL");
	}
};

await endSession();
