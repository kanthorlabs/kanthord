import { readdir, readFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { Limit } from "@kanthord/contracts/src/parallel.ts";
import { stopLimitSecond } from "@kanthord/contracts/src/v1/agent.ts";
import { sessionEntry } from "./entry.ts";

const processDirectory = "/proc";
const argumentSeparator = "\0";
const stateMarker = ") ";
const endedStateList = ["Z", "X"];
const goneState = "X";
const waitStep = 50;
const millisecondPerSecond = 1000;

const textOf = async (path: string): Promise<string> => {
	try {
		return await readFile(path, "utf8");
	} catch {
		return "";
	}
};

const isSessionEntry = async (id: string): Promise<boolean> =>
	Number.isInteger(Number(id)) &&
	(await textOf(`${processDirectory}/${id}/cmdline`)).split(
		argumentSeparator,
	)[1] === sessionEntry;

const stateOf = async (id: number): Promise<string> => {
	const stat = await textOf(`${processDirectory}/${id}/stat`);
	return stat === ""
		? goneState
		: stat.charAt(stat.lastIndexOf(stateMarker) + stateMarker.length);
};

const isAlive = async (id: number): Promise<boolean> =>
	!endedStateList.includes(await stateOf(id));

const aliveListOf = async (idList: number[]): Promise<number[]> => {
	const limit = new Limit();
	const aliveList = await Promise.all(
		idList.map(async (id) => {
			using _slot = await limit.take();
			return await isAlive(id);
		}),
	);
	return idList.filter((_, position) => aliveList[position]);
};

const sessionIdListOf = async (): Promise<number[]> => {
	const nameList = await readdir(processDirectory);
	const limit = new Limit();
	const matchList = await Promise.all(
		nameList.map(async (name) => {
			using _slot = await limit.take();
			return await isSessionEntry(name);
		}),
	);
	return nameList.filter((_, position) => matchList[position]).map(Number);
};

const signal = (id: number, name: NodeJS.Signals): void => {
	try {
		process.kill(id, name);
	} catch {
		return;
	}
};

const endSession = async (): Promise<void> => {
	const idList = await sessionIdListOf();
	for (const id of idList) {
		signal(id, "SIGTERM");
	}
	const start = Date.now();
	while (
		(await aliveListOf(idList)).length > 0 &&
		Date.now() - start < stopLimitSecond * millisecondPerSecond
	) {
		await sleep(waitStep);
	}
	for (const id of await aliveListOf(idList)) {
		signal(id, "SIGKILL");
	}
};

await endSession();
