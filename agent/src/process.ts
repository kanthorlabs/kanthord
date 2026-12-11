import { existsSync, readdirSync, readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

interface ProcessStat {
	id: number;
	state: string;
	parentId: number;
	startTime: number;
}

const containerFile = "/run/.containerenv";
const initId = 1;
const outsideId = 0;
const processDirectory = "/proc";
const stateMarker = ") ";
const parentField = 1;
const startTimeField = 19;
const endedStateList = ["Z", "X"];
const goneState = "X";
const waitStep = 10;
const waitLimit = 1000;

const statOf = (id: number): ProcessStat => {
	try {
		const text = readFileSync(`${processDirectory}/${id}/stat`, "utf8");
		const fieldList = text
			.slice(text.lastIndexOf(stateMarker) + stateMarker.length)
			.split(" ");
		return {
			id,
			state: fieldList[0] ?? goneState,
			parentId: Number(fieldList[parentField]),
			startTime: Number(fieldList[startTimeField]),
		};
	} catch {
		return { id, state: goneState, parentId: 0, startTime: 0 };
	}
};

const isAlive = (id: number): boolean =>
	!endedStateList.includes(statOf(id).state);

const processIdList = (): number[] =>
	readdirSync(processDirectory)
		.map(Number)
		.filter((id) => Number.isInteger(id) && id > 0);

const mainIdOf = (statList: ProcessStat[]): number | undefined =>
	statList
		.filter((stat) => stat.parentId === initId)
		.toSorted(
			(first, second) =>
				first.startTime - second.startTime || first.id - second.id,
		)
		.at(0)?.id;

const kill = (id: number): void => {
	try {
		process.kill(id, "SIGKILL");
	} catch {
		return;
	}
};

export const isInContainer = (): boolean => existsSync(containerFile);

const isEntryOfContainer = (): boolean =>
	isInContainer() && statOf(process.pid).parentId === outsideId;

export const endOtherProcess = async (): Promise<void> => {
	if (!isEntryOfContainer()) {
		return;
	}
	const statList = processIdList().map(statOf);
	const keptList = [
		initId,
		process.pid,
		process.pid === initId ? initId : mainIdOf(statList),
	];
	const otherList = statList
		.map((stat) => stat.id)
		.filter((id) => !keptList.includes(id));
	for (const id of otherList) {
		kill(id);
	}
	const start = Date.now();
	while (otherList.some(isAlive) && Date.now() - start < waitLimit) {
		await sleep(waitStep);
	}
};
