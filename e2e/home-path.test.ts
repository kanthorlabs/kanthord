import assert from "node:assert/strict";
import { test } from "node:test";
import { runHomePathCheck } from "./support/home-path.ts";

test("accepts text that writes a home path with $HOME", async () => {
	const result = await runHomePathCheck({
		"guide.md": [
			"Open $HOME/project/docs or ~/.config/kanthord.",
			"See [the docs](docs) and https://example.com/home/page.",
		].join("\n"),
	});
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
});

test("edge: refuses a home path in a text, a link and a URL, names each place and does not repeat the user name", async () => {
	const mac = ["", "Users", "someone", "docs"].join("/");
	const linux = ["", "home", "someone", "docs"].join("/");
	const result = await runHomePathCheck({
		".gitignore": "ignored.md\n",
		"ignored.md": mac,
		"guide.md": `Fine.\nOpen ${mac}.\nSee [the docs](${linux}).\n`,
		"config.json": `{ "store": "file://${linux}" }\n`,
	});
	assert.equal(result.status, 1);
	assert.deepEqual(
		result.stderr
			.trim()
			.split("\n")
			.map((line) => line.split(": ")[0])
			.sort(),
		["config.json:1", "guide.md:2", "guide.md:3"],
	);
	assert.ok(!result.stderr.includes("someone"));
});
