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

const assertRefused = async (
	argumentList: string[],
	{ code, detail }: RefusalParams,
) => {
	await using home = await createInstance();
	const result = await runAtHome(home.path, ["--json", ...argumentList]);
	readRefusal(result, { code, detail, status: 2 });
};

const createList = ["repository", "create", "file:///srv/git/api.git"];

test("refuses --name on repository list", async () => {
	await assertRefused(["repository", "list", "--name", "acme/api"], {
		code: "error.cli.option.unknown",
		detail: { option: "--name" },
	});
});

test("edge: refuses an option of repository create on another command", async () => {
	const code = "error.cli.option.unknown";
	await assertRefused(["repository", "get", "acme/api", "--template-title=x"], {
		code,
		detail: { option: "--template-title" },
	});
	await assertRefused(
		["--template-branch", "x", "repository", "list", "--help"],
		{
			code,
			detail: { option: "--template-branch" },
		},
	);
	await assertRefused(["--name", "acme/api"], {
		code,
		detail: { option: "--name" },
	});
});

test("edge: refuses an option without its value", async () => {
	for (const option of ["--name", "--template-branch", "--template-title"]) {
		const refusal = {
			code: "error.cli.option.value_missing",
			detail: { option },
		};
		await assertRefused([...createList, option], refusal);
		await assertRefused([...createList, `${option}=`], refusal);
		await assertRefused([...createList, option, ""], refusal);
	}
});

test("edge: refuses an option that is given twice", async () => {
	for (const option of ["--name", "--template-branch", "--template-title"]) {
		await assertRefused([...createList, option, "a", option, "b"], {
			code: "error.cli.option.repeated",
			detail: { option },
		});
	}
});

test("edge: prints the errors of the command line in their order", async () => {
	const wrongList = ["--name", "A", "--template-title", "{x}"];
	await assertRefused(["repository", "create", ...wrongList], {
		code: "error.cli.argument.missing",
		detail: { argument: "address" },
	});
	await assertRefused([...createList, "word", ...wrongList], {
		code: "error.cli.argument.unexpected",
		detail: { argument: "word" },
	});
	await assertRefused(["repository", "create", "api", ...wrongList], {
		code: "error.cli.argument.invalid",
		detail: { argument: "address" },
	});
	await assertRefused([...createList, ...wrongList], {
		code: "error.cli.option.invalid",
		detail: { option: "--name" },
	});
});

test("edge: takes an option before the command", async () => {
	await using home = await createInstance();
	const address = await createRemote(join(home.path, "remote", "api.git"));

	const result = await create(home.path, ["--name=acme/api", address]);
	const before = await runAtHome(home.path, [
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
