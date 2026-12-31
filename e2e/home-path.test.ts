import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { childLimit } from "./support/limit.ts";

const check = resolve(import.meta.dirname, "..", "checks", "home-path.ts");

const run = (textByFile: Record<string, string>) => {
	using directory = mkdtempDisposableSync(join(tmpdir(), "home-path-"));
	execFileSync("git", ["init", "--quiet"], {
		cwd: directory.path,
		timeout: childLimit,
	});
	for (const [file, text] of Object.entries(textByFile)) {
		writeFileSync(join(directory.path, file), text);
	}
	return spawnSync("node", [check], {
		cwd: directory.path,
		encoding: "utf8",
		timeout: childLimit,
	});
};

test("accepts text that writes a home path with $HOME", () => {
	const result = run({
		"guide.md": [
			"Open $HOME/project/docs or ~/.config/kanthord.",
			"See [the docs](docs) and https://example.com/home/page.",
		].join("\n"),
	});
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
});

test("edge: refuses a home path in a text, a link and a URL, names each place and does not repeat the user name", () => {
	const mac = ["", "Users", "someone", "docs"].join("/");
	const linux = ["", "home", "someone", "docs"].join("/");
	const result = run({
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
