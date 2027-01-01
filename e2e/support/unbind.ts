import assert from "node:assert/strict";
import { z } from "zod";
import { projectName } from "./bind.ts";
import { runAtHome } from "./home.ts";
import { readProjectState } from "./project.ts";
import { placeSchema, textListSchema, textSchema } from "./schema.ts";

type Home = { path: string; id: string };

type RefusedParams = {
	code: string;
	detail: Record<string, string | string[]>;
	status: number;
};

const refusedSchema = z.object({
	code: textSchema,
	detail: z.record(textSchema, z.union([textSchema, textListSchema])),
	status: z.int(),
});

export const unbind = (home: string, argumentList: string[]) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedArgumentList = z.parse(textListSchema, argumentList);
	return runAtHome(checkedHome, [
		"--json",
		"project",
		"unbind",
		...checkedArgumentList,
	]);
};

export const mustUnbind = async (home: string, argumentList: string[]) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedArgumentList = z.parse(textListSchema, argumentList);
	const result = await unbind(checkedHome, checkedArgumentList);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	return JSON.parse(result.stdout);
};

export const assertUnbindRefused = async (
	home: Home,
	argumentList: string[],
	params: RefusedParams,
) => {
	const checkedHome = z.parse(placeSchema, home);
	const checkedArgumentList = z.parse(textListSchema, argumentList);
	const checkedParams = z.parse(refusedSchema, params);
	const { path, id } = checkedHome;
	const { code, detail, status } = checkedParams;
	const before = await readProjectState(path, id);

	const result = await unbind(path, checkedArgumentList);

	const context = `${result.stderr}${result.stdout}`;
	assert.equal(result.status, status, context);
	assert.equal(result.stdout, "", context);
	const failure = JSON.parse(result.stderr);
	assert.equal(failure.code, code, context);
	assert.deepEqual(failure.detail, detail, context);
	assert.equal(await readProjectState(path, id), before);
};

export const assertUsed = async (home: Home, tasks: string[]) => {
	const checkedHome = z.parse(placeSchema, home);
	const checkedTaskList = z.parse(textListSchema, tasks);
	const bindingList = [
		{ kind: "repository", binding: "api" },
		{ kind: "llm", binding: "luna" },
	];
	for (const { kind, binding } of bindingList) {
		await assertUnbindRefused(checkedHome, [projectName, kind, binding], {
			code: "error.project.binding.in_use",
			detail: { kind, binding, tasks: checkedTaskList },
			status: 1,
		});
	}
};
