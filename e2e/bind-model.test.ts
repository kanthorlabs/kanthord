import assert from "node:assert/strict";
import { test } from "node:test";
import {
	assertBindRefused,
	bind,
	createBindable,
	mustBind,
	projectName,
	readBoundState,
} from "./support/bind.ts";

const sol = [projectName, "llm", "sol"];

type RefusedParams = { code: string; detail: Record<string, string> };

const assertUnverified = async (
	model: string,
	{ code, detail }: RefusedParams,
) => {
	await using home = await createBindable();
	const before = await readBoundState(home);

	const result = await bind(home.path, [...sol, model]);

	assertBindRefused(result, { code, detail, status: 1 });
	assert.equal(await readBoundState(home), before);
};

test("refuses a model that pi does not know and stores nothing", async () => {
	await assertUnverified("scripted/nothing:high", {
		code: "error.agent.model.unknown",
		detail: { model: "scripted/nothing" },
	});
});

test("edge: refuses a provider without a login", async () => {
	await assertUnverified("keyless/happy-path:high", {
		code: "error.agent.login.missing",
		detail: { provider: "keyless" },
	});
});

test("edge: names the unknown model before the missing login", async () => {
	for (const model of ["keyless/nothing", "nothing/happy-path"]) {
		await assertUnverified(`${model}:high`, {
			code: "error.agent.model.unknown",
			detail: { model },
		});
	}
});

test("edge: keeps the stored model when the new one is refused", async () => {
	await using home = await createBindable();
	await mustBind(home.path, [...sol, "scripted/happy-path:high"]);
	const before = await readBoundState(home);

	const result = await bind(home.path, [...sol, "keyless/happy-path:low"]);

	assertBindRefused(result, {
		code: "error.agent.login.missing",
		detail: { provider: "keyless" },
		status: 1,
	});
	assert.equal(await readBoundState(home), before);
});
