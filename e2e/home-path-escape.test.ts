import assert from "node:assert/strict";
import { test } from "node:test";
import { runHomePathCheck } from "./support/home-path.ts";

test("accepts a URL and a relative path that follow an escaped line end or tab", async () => {
	const textList = [
		"https://example.com/home/page",
		"src/home/list.ts",
		"cwd:\nhttps://example.com/home/page",
		"cwd:\tsrc/home/list.ts",
		"cwd:\r$HOME/docs",
	];
	const result = await runHomePathCheck({
		"result.jsonl": textList
			.map((answer) => JSON.stringify({ answer }))
			.join("\n"),
	});
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
});

test("edge: refuses a home path right after an escaped line end or tab, names each line and does not repeat the user name", async () => {
	const mac = ["", "Users", "someone", "docs"].join("/");
	const linux = ["", "home", "someone", "docs"].join("/");
	const textList = [`cwd:\n${mac}`, `cwd:\t${linux}`, `cwd:\r${mac}`];
	const result = await runHomePathCheck({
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
