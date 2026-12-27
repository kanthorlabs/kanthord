import assert from "node:assert/strict";
import { test } from "node:test";
import {
	assertBindRefused,
	bind,
	createBindable,
	projectName,
	readBoundState,
} from "./support/bind.ts";

const sol = [projectName, "llm", "sol"];

const model = "scripted/happy-path:high";

type RefusedParams = {
	code: string;
	detail: Record<string, string>;
	status: number;
};

const assertRefused = (argumentList: string[], params: RefusedParams) => {
	using home = createBindable();
	const before = readBoundState(home);

	const result = bind(home.path, argumentList);

	assertBindRefused(result, params);
	assert.equal(readBoundState(home), before);
};

test("reads a model with a / and a : of its own into its three parts", () => {
	assertRefused([...sol, "scripted/vendor/happy-path:tee:high"], {
		code: "error.agent.model.unknown",
		detail: { model: "scripted/vendor/happy-path:tee" },
		status: 1,
	});
});

test("edge: refuses a model of another form", () => {
	const valueList = [
		"happy-path:high",
		"/happy-path:high",
		"scripted/:high",
		"scripted:high",
		"scripted/happy-path",
		"scripted/happy-path:",
		"scripted/happy-path:huge",
		"scripted/happy-path:High",
		"scripted/happy-path:high:tee",
	];
	for (const value of valueList) {
		assertRefused([...sol, value], {
			code: "error.cli.argument.invalid",
			detail: { argument: "model" },
			status: 2,
		});
	}
});

test("edge: names the argument that is missing", () => {
	const nameList = ["binding", "model"];
	for (const [count, argument] of nameList.entries()) {
		assertRefused(sol.slice(0, count + 2), {
			code: "error.cli.argument.missing",
			detail: { argument },
			status: 2,
		});
	}
});

test("edge: refuses an unknown kind", () => {
	for (const kind of ["model", "LLM", ""]) {
		assertRefused([projectName, kind, "sol", model], {
			code: "error.cli.argument.invalid",
			detail: { argument: "kind" },
			status: 2,
		});
	}
});

test("edge: refuses the options of a repository binding", () => {
	const caseList = [
		{ option: "--ref-base", value: "main" },
		{ option: "--setup", value: "first" },
		{ option: "--regression", value: "check=true" },
	];
	for (const { option, value } of caseList) {
		assertRefused([...sol, model, option, value], {
			code: "error.cli.option.unknown",
			detail: { option },
			status: 2,
		});
	}
});
