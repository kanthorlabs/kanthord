import assert from "node:assert/strict";
import { test } from "node:test";
import { runStaticCheck } from "./support/repository.ts";

const homePath = ["", "Users", "someone", "docs"].join("/");

test("accepts a repository that passes every static check", async () => {
	const result = await runStaticCheck({
		"src/count.ts": "export const count: number = 1;\n",
		"guide.md": "Open $HOME/docs.\n",
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: reports a type error, a format error and a home path in one run", async () => {
	const result = await runStaticCheck({
		"src/count.ts": 'export const count: number = "one";\n',
		"src/total.ts": "export const total   =   2;\n",
		"guide.md": `Fine.\nOpen ${homePath}.\n`,
	});
	assert.equal(result.status, 1, result.output);
	for (const place of [
		"src/count.ts(1,14): error TS2322",
		"src/total.ts format",
		"guide.md:2: home-path:",
	]) {
		assert.ok(result.output.includes(place), result.output);
	}
});
