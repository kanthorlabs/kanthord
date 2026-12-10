import { readdirSync, readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

const initId = 1;
const everyProcess = -1;
const processDirectory = "/proc";
const stateMarker = ") ";
const endedStateList = ["Z", "X"];
const goneState = "X";
const waitStep = 10;
const waitLimit = 1000;

const stateOf = (id: string): string => {
	try {
		const stat = readFileSync(`${processDirectory}/${id}/stat`, "utf8");
		return stat.charAt(stat.lastIndexOf(stateMarker) + stateMarker.length);
	} catch {
		return goneState;
	}
};

const isOtherProcess = (name: string): boolean =>
	Number.isInteger(Number(name)) && Number(name) !== initId;

const hasOtherProcess = (): boolean =>
	readdirSync(processDirectory)
		.filter(isOtherProcess)
		.some((id) => !endedStateList.includes(stateOf(id)));

const killOtherProcess = (): boolean => {
	try {
		return process.kill(everyProcess, "SIGKILL");
	} catch {
		return false;
	}
};

export const endOtherProcess = async (): Promise<void> => {
	if (process.pid !== initId || !killOtherProcess()) {
		return;
	}
	const start = Date.now();
	while (hasOtherProcess() && Date.now() - start < waitLimit) {
		await sleep(waitStep);
	}
};
