import assert from "node:assert/strict";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { locateConfig, runAtHome, writeConfig } from "./support/home.ts";
import {
	createProject,
	listProject,
	projectText,
	writeProjectFile,
} from "./support/project.ts";
import { createInstance, hasStore } from "./support/remote.ts";

type RefusedParams = { code: string; detail: Record<string, string> };

const address = "https://user:secret@github.com/acme/api";

const fileInvalid = {
	code: "error.cli.argument.invalid",
	detail: { argument: "file" },
};

const configInvalid = {
	code: "error.cli.option.invalid",
	detail: { option: "--config" },
};

const assertRefused = (argumentList: string[], params: RefusedParams) => {
	using home = createInstance();
	const json = runAtHome(home.path, ["--json", ...argumentList]);
	assert.equal(json.status, 2, json.stderr);
	assert.equal(json.stdout, "");
	assert.equal(json.stderr.includes("secret"), false, json.stderr);
	const failure = JSON.parse(json.stderr);
	assert.equal(failure.code, params.code, json.stderr);
	assert.deepEqual(failure.detail, params.detail, json.stderr);

	const text = runAtHome(home.path, argumentList);
	assert.equal(text.status, 2, text.stderr);
	assert.equal(text.stdout, "");
	assert.equal(text.stderr.includes("secret"), false, text.stderr);
	assert.equal(hasStore(home.path), false);
};

test("refuses a project file that is an address", () => {
	assertRefused(["project", "create", address], fileInvalid);
});

test("edge: refuses a config that is an address, also with a default config", () => {
	assertRefused(["--config", address, "repository", "list"], configInvalid);
	assertRefused([`--config=${address}`, "project", "list"], configInvalid);
});

test("edge: refuses a config address before the config file is read", () => {
	using home = createInstance();
	writeConfig(locateConfig(home.path), { version: 2 });
	const config = pathToFileURL(locateConfig(home.path)).href;

	const result = runAtHome(home.path, [
		"--json",
		"--config",
		config,
		"repository",
		"list",
	]);

	assert.equal(result.status, 2, result.stderr);
	assert.equal(JSON.parse(result.stderr).code, configInvalid.code);
});

test("edge: prints the usage for a config address without a command", () => {
	using home = createInstance();

	const result = runAtHome(home.path, ["--config", address]);

	assert.equal(result.status, 2, result.stderr);
	assert.equal(result.stderr.startsWith("Usage: "), true, result.stderr);
	assert.equal(result.stderr.includes("secret"), false, result.stderr);
});

test("edge: takes a config and a project file that are paths", () => {
	using home = createInstance();
	writeProjectFile(home.path, projectText);

	const created = createProject(home.path, "project.md");
	const listed = runAtHome(home.path, [
		"--config",
		locateConfig(home.path),
		"--json",
		"project",
		"list",
	]);

	assert.equal(created.status, 0, created.stderr);
	assert.equal(listed.status, 0, listed.stderr);
	assert.equal(listProject(home.path).length, 1);
});
