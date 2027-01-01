import assert from "node:assert/strict";
import { projectName } from "./bind.ts";
import { runAtHome } from "./home.ts";
import { readProjectState } from "./project.ts";

type Home = { path: string; id: string };

type RefusedParams = {
	code: string;
	detail: Record<string, string | string[]>;
	status: number;
};

export const unbind = (home: string, argumentList: string[]) =>
	runAtHome(home, ["--json", "project", "unbind", ...argumentList]);

export const mustUnbind = async (home: string, argumentList: string[]) => {
	const result = await unbind(home, argumentList);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	return JSON.parse(result.stdout);
};

export const assertUnbindRefused = async (
	{ path, id }: Home,
	argumentList: string[],
	params: RefusedParams,
) => {
	const { code, detail, status } = params;
	const before = await readProjectState(path, id);

	const result = await unbind(path, argumentList);

	const context = `${result.stderr}${result.stdout}`;
	assert.equal(result.status, status, context);
	assert.equal(result.stdout, "", context);
	const failure = JSON.parse(result.stderr);
	assert.equal(failure.code, code, context);
	assert.deepEqual(failure.detail, detail, context);
	assert.equal(await readProjectState(path, id), before);
};

export const assertUsed = async (home: Home, tasks: string[]) => {
	const bindingList = [
		{ kind: "repository", binding: "api" },
		{ kind: "llm", binding: "luna" },
	];
	for (const { kind, binding } of bindingList) {
		await assertUnbindRefused(home, [projectName, kind, binding], {
			code: "error.project.binding.in_use",
			detail: { kind, binding, tasks },
			status: 1,
		});
	}
};
