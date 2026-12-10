import { appendFileSync, existsSync } from "node:fs";

const sessionTrace = "/work/session-trace.log";

export const trace = (label: string): void => {
	const path =
		process.env.KANTHORD_TRACE ??
		(existsSync("/work") ? sessionTrace : undefined);
	if (path === undefined) return;
	appendFileSync(
		path,
		`${label} ${Date.now()} up=${Math.round(performance.now())}\n`,
	);
};
