import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";

const check = resolve(import.meta.dirname, "..", "checks", "home-path.ts");
const timeout = 30_000;

const run = (textByFile: Record<string, string>) => {
	using directory = mkdtempDisposableSync(join(tmpdir(), "home-path-escape-"));
	execFileSync("git", ["init", "--quiet"], { cwd: directory.path, timeout });
	for (const [file, text] of Object.entries(textByFile)) {
		writeFileSync(join(directory.path, file), text);
	}
	return spawnSync("node", [check], {
		cwd: directory.path,
		encoding: "utf8",
		timeout,
	});
};

test("accepts a URL and a relative path that follow an escaped line end or tab", () => {
	const textList = [
		"https://example.com/home/page",
		"src/home/list.ts",
		"cwd:\nhttps://example.com/home/page",
		"cwd:\tsrc/home/list.ts",
		"cwd:\r$HOME/docs",
	];
	const result = run({
		"result.jsonl": textList
			.map((answer) => JSON.stringify({ answer }))
			.join("\n"),
	});
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
});

test("edge: refuses a home path right after an escaped line end or tab, names each line and does not repeat the user name", () => {
	const mac = ["", "Users", "someone", "docs"].join("/");
	const linux = ["", "home", "someone", "docs"].join("/");
	const textList = [`cwd:\n${mac}`, `cwd:\t${linux}`, `cwd:\r${mac}`];
	const result = run({
		"result.jsonl": textList
			.map((answer) => JSON.stringify({ answer }))
			.join("\n"),
	});
	assert.equal(result.status, 1);
	assert.deepEqual(
		result.stderr
			.trim()
			.split("\n")
			.map((line) => line.split(": ").slice(0, 2)),
		[
			["result.jsonl:1", "home-path"],
			["result.jsonl:2", "home-path"],
			["result.jsonl:3", "home-path"],
		],
	);
	assert.ok(!result.stderr.includes("someone"));
});
