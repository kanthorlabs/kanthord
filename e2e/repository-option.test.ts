import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { runAtHome } from "./support/home.ts";
import {
	create,
	createInstance,
	createRemote,
	readRefusal,
} from "./support/remote.ts";

type RefusalParams = { code: string; detail: Record<string, string> };

const assertRefused = (
	argumentList: string[],
	{ code, detail }: RefusalParams,
) => {
	using home = createInstance();
	const result = runAtHome(home.path, ["--json", ...argumentList]);
	readRefusal(result, { code, detail, status: 2 });
};

const createList = ["repository", "create", "file:///srv/git/api.git"];

test("refuses --name on repository list", () => {
	assertRefused(["repository", "list", "--name", "acme/api"], {
		code: "error.cli.option.unknown",
		detail: { option: "--name" },
	});
});

test("edge: refuses an option of repository create on another command", () => {
	const code = "error.cli.option.unknown";
	assertRefused(["repository", "get", "acme/api", "--template-title=x"], {
		code,
		detail: { option: "--template-title" },
	});
	assertRefused(["--template-branch", "x", "repository", "list", "--help"], {
		code,
		detail: { option: "--template-branch" },
	});
	assertRefused(["--name", "acme/api"], {
		code,
		detail: { option: "--name" },
	});
});

test("edge: refuses an option without its value", () => {
	for (const option of ["--name", "--template-branch", "--template-title"]) {
		const refusal = {
			code: "error.cli.option.value_missing",
			detail: { option },
		};
		assertRefused([...createList, option], refusal);
		assertRefused([...createList, `${option}=`], refusal);
		assertRefused([...createList, option, ""], refusal);
	}
});

test("edge: refuses an option that is given twice", () => {
	for (const option of ["--name", "--template-branch", "--template-title"]) {
		assertRefused([...createList, option, "a", option, "b"], {
			code: "error.cli.option.repeated",
			detail: { option },
		});
	}
});

test("edge: prints the errors of the command line in their order", () => {
	const wrongList = ["--name", "A", "--template-title", "{x}"];
	assertRefused(["repository", "create", ...wrongList], {
		code: "error.cli.argument.missing",
		detail: { argument: "address" },
	});
	assertRefused([...createList, "word", ...wrongList], {
		code: "error.cli.argument.unexpected",
		detail: { argument: "word" },
	});
	assertRefused(["repository", "create", "api", ...wrongList], {
		code: "error.cli.argument.invalid",
		detail: { argument: "address" },
	});
	assertRefused([...createList, ...wrongList], {
		code: "error.cli.option.invalid",
		detail: { option: "--name" },
	});
});

test("edge: takes an option before the command", () => {
	using home = createInstance();
	const address = createRemote(join(home.path, "remote", "api.git"));

	const result = create(home.path, ["--name=acme/api", address]);
	const before = runAtHome(home.path, [
		"--name",
		"acme/other",
		"--json",
		"repository",
		"create",
		address,
	]);

	assert.equal(result.status, 0, result.stderr);
	assert.equal(before.status, 0, before.stderr);
	assert.equal(JSON.parse(before.stdout).name, "acme/other");
});
