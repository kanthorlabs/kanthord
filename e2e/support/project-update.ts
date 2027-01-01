import assert from "node:assert/strict";
import { z } from "zod";
import { runAtHome } from "./home.ts";
import { projectText, writeProjectFile } from "./project.ts";
import { textListSchema, textSchema } from "./schema.ts";

const changeSchema = z.tuple([textSchema, textSchema]);

export const runProjectUpdate = (home: string, argumentList: string[]) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedArgumentList = z.parse(textListSchema, argumentList);
	return runAtHome(checkedHome, [
		"--json",
		"project",
		"update",
		...checkedArgumentList,
	]);
};

export const mustUpdateProject = async (
	home: string,
	argumentList: string[],
) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedArgumentList = z.parse(textListSchema, argumentList);
	const result = await runProjectUpdate(checkedHome, checkedArgumentList);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	return result.stdout;
};

export const writeChangedProject = (home: string, change: [string, string]) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedChange = z.parse(changeSchema, change);
	const [from, to] = checkedChange;
	assert.ok(projectText.includes(from), from);
	return writeProjectFile(
		checkedHome,
		projectText.replace(from, () => to),
	);
};
