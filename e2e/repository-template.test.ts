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

const assertInvalid = (option: string, template: string) => {
	using home = createInstance();
	const address = "file:///srv/git/api.git";

	readRefusal(create(home.path, [address, option, template]), {
		code: "error.cli.option.invalid",
		detail: { option },
		status: 2,
	});

	assert.equal(hasStore(home.path), false, template);
};

const assertStored = (branch: string, title: string) => {
	using home = createInstance();
	const address = createRemote(join(home.path, "remote", "api.git"));
	const optionList = [`--template-branch=${branch}`];

	const result = create(home.path, [
		address,
		...optionList,
		`--template-title=${title}`,
	]);

	assert.equal(result.status, 0, result.stderr);
	const shown = runAtHome(home.path, [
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

test("stores the two templates that are given", () => {
	assertStored("work/{project}/{type}-{task}", "[{project}] {task}: {title}");
});

test("edge: stores a template that YAML would read as another value", () => {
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
		assertStored("{task}_{project}", title);
	}
});

test("edge: refuses a placeholder that a template does not have", () => {
	for (const template of [
		"{project}/{task}/{title}",
		"{project}/{task}/{name}",
		"{project}/{task}/{}",
		"{project}/{task}/{Type}",
	]) {
		assertInvalid("--template-branch", template);
	}
	assertInvalid("--template-title", "{name}: {title}");
});

test("edge: refuses a branch without the project or the task", () => {
	for (const template of ["{type}/{task}", "{type}/{project}", "main"]) {
		assertInvalid("--template-branch", template);
	}
});

test("edge: refuses a template that is no branch name", () => {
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
		assertInvalid("--template-branch", template);
	}
});

test("edge: refuses a branch that two tasks could get", () => {
	for (const template of [
		"{project}-{task}",
		"{project}{task}",
		"{task}-{project}",
		"{type}/{project}-{type}-{task}",
		"{project}9a{task}",
		"{project}/{project}-{task}",
		"{project}/{task}/{project}-{task}",
	]) {
		assertInvalid("--template-branch", template);
	}
});

test("edge: refuses a control character and a line end", () => {
	for (const character of [10, 13, 9, 27, 127, 133, 8232, 8233]) {
		const end = String.fromCodePoint(character);
		assertInvalid("--template-branch", `{project}/{task}${end}`);
		assertInvalid("--template-title", `{title}${end}`);
	}
});
