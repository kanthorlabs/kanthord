import assert from "node:assert/strict";
import { test } from "node:test";
import {
	createHome,
	locateConfig,
	locateRecord,
	locateStore,
	repositoryRecord,
	runAtHome,
	writeConfig,
	writeText,
} from "./support/home.ts";

const getArgumentList = ["repository", "get", "kanthorlabs/kanthord"];

const createStore = () => {
	const home = createHome();
	writeConfig(locateConfig(home.path), { version: 1 });
	const store = locateStore(home.path);
	writeText(locateRecord(store, "kanthorlabs/kanthord"), repositoryRecord);
	return home;
};

test("prints the record of epic 0 as one JSON object", () => {
	using home = createStore();

	const result = runAtHome(home.path, [...getArgumentList, "--json"]);

	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	assert.equal(
		result.stdout,
		`${JSON.stringify({
			version: 1,
			name: "kanthorlabs/kanthord",
			address: "git@github.com:kanthorlabs/kanthord.git",
			platform: "github",
			template_branch: "{type}/{project}/{task}",
			template_title: "{type}: {title}",
		})}\n`,
	);
});

test("edge: prints the line that repository list prints for it", () => {
	using home = createStore();
	const name = "acme/.api_v2-x";
	writeText(
		locateRecord(locateStore(home.path), name),
		repositoryRecord.replaceAll("kanthorlabs/kanthord", name),
	);

	const listed = runAtHome(home.path, ["repository", "list", "--json"]);
	const shown = runAtHome(home.path, ["--json", "repository", "get", name]);

	assert.equal(shown.status, 0, shown.stderr);
	const [line] = listed.stdout.split("\n");
	assert.equal(shown.stdout, `${line}\n`);
});

test("edge: prints text for a person without --json", () => {
	using home = createStore();

	const result = runAtHome(home.path, getArgumentList);

	assert.equal(result.status, 0, result.stderr);
	assert.ok(result.stdout.includes("kanthorlabs/kanthord"), result.stdout);
});
