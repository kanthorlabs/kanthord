import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { runAtHome } from "./support/home.ts";
import {
	create,
	createInstance,
	createRemote,
	hasStore,
	readRefusal,
} from "./support/remote.ts";

const assertInvalid = async (option: string, template: string) => {
	await using home = await createInstance();
	const address = "file:///srv/git/api.git";

	readRefusal(await create(home.path, [address, option, template]), {
		code: "error.cli.option.invalid",
		detail: { option },
		status: 2,
	});

	assert.equal(await hasStore(home.path), false, template);
};

const assertStored = async (branch: string, title: string) => {
	await using home = await createInstance();
	const address = await createRemote(join(home.path, "remote", "api.git"));
	const optionList = [`--template-branch=${branch}`];

	const result = await create(home.path, [
		address,
		...optionList,
		`--template-title=${title}`,
	]);

	assert.equal(result.status, 0, result.stderr);
	const shown = await runAtHome(home.path, [
		"--json",
		"repository",
		"get",
		"local/api",
	]);
	assert.equal(shown.stdout, result.stdout, shown.stderr);
	const record = JSON.parse(shown.stdout);
	assert.equal(record.template_branch, branch);
	assert.equal(record.template_title, title);
};

test("stores the two templates that are given", async () => {
	await assertStored(
		"work/{project}/{type}-{task}",
		"[{project}] {task}: {title}",
	);
});

test("edge: stores a template that YAML would read as another value", async () => {
	const longTitle = `${"word ".repeat(40)}{title}`;
	for (const title of [
		"null",
		"true",
		"12",
		'"{title}"',
		"'{title}' # x: y",
		" {title} ",
		"- {title}",
		longTitle,
	]) {
		await assertStored("{task}_{project}", title);
	}
});

test("edge: refuses a placeholder that a template does not have", async () => {
	for (const template of [
		"{project}/{task}/{title}",
		"{project}/{task}/{name}",
		"{project}/{task}/{}",
		"{project}/{task}/{Type}",
	]) {
		await assertInvalid("--template-branch", template);
	}
	await assertInvalid("--template-title", "{name}: {title}");
});

test("edge: refuses a branch without the project or the task", async () => {
	for (const template of ["{type}/{task}", "{type}/{project}", "main"]) {
		await assertInvalid("--template-branch", template);
	}
});

test("edge: refuses a template that is no branch name", async () => {
	for (const template of [
		"{project} {task}",
		"-{project}/{task}",
		"{project}/{task}.",
		"{project}/..{task}",
		"{project}@{{task}",
		"{project}~{task}",
		"{project}^{task}",
		"{project}:{task}",
		"{project}?{task}",
		"{project}*{task}",
		"{project}[{task}",
		"{project}\\{task}",
		"{project}\t{task}",
		"/{project}/{task}",
		"{project}/{task}/",
		"{project}//{task}",
		"{project}/.{task}",
		".{project}/{task}",
		"{project}.lock/{task}",
		"{project}/{task}.lock",
	]) {
		await assertInvalid("--template-branch", template);
	}
});

test("edge: refuses a branch that two tasks could get", async () => {
	for (const template of [
		"{project}-{task}",
		"{project}{task}",
		"{task}-{project}",
		"{type}/{project}-{type}-{task}",
		"{project}9a{task}",
		"{project}/{project}-{task}",
		"{project}/{task}/{project}-{task}",
	]) {
		await assertInvalid("--template-branch", template);
	}
});

test("edge: refuses a control character and a line end", async () => {
	for (const character of [10, 13, 9, 27, 127, 133, 8232, 8233]) {
		const end = String.fromCodePoint(character);
		await assertInvalid("--template-branch", `{project}/{task}${end}`);
		await assertInvalid("--template-title", `{title}${end}`);
	}
});
