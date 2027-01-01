import assert from "node:assert/strict";
import { runAtHome } from "./home.ts";
import { projectText, writeProjectFile } from "./project.ts";

export const runProjectUpdate = (home: string, argumentList: string[]) =>
	runAtHome(home, ["--json", "project", "update", ...argumentList]);

export const mustUpdateProject = async (
	home: string,
	argumentList: string[],
) => {
	const result = await runProjectUpdate(home, argumentList);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	return result.stdout;
};

export const writeChangedProject = (
	home: string,
	[from, to]: [string, string],
) => {
	assert.ok(projectText.includes(from), from);
	return writeProjectFile(
		home,
		projectText.replace(from, () => to),
	);
};
