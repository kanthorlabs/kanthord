import assert from "node:assert/strict";
import { test } from "node:test";
import { matchSelector } from "./label.ts";

const label = { worker: "coder", language: "typescript", tier: "backend" };

test("happy case: a selector matches when the label holds every pair", () => {
	assert.equal(matchSelector({ worker: "coder" }, label), true);
	assert.equal(
		matchSelector({ worker: "coder", language: "typescript" }, label),
		true,
	);
	assert.equal(matchSelector(label, label), true);
});

test("edge case: an empty selector matches every label, and a different value or a missing key matches none", () => {
	assert.equal(matchSelector({}, label), true);
	assert.equal(matchSelector({}, {}), true);
	assert.equal(matchSelector({ worker: "examine" }, label), false);
	assert.equal(matchSelector({ worker: "Coder" }, label), false);
	assert.equal(
		matchSelector({ worker: "coder", language: "go" }, label),
		false,
	);
	assert.equal(matchSelector({ worker: "coder", region: "eu" }, label), false);
	assert.equal(matchSelector({ ...label, region: "eu" }, label), false);
	assert.equal(matchSelector({ worker: "coder" }, {}), false);
});

test("edge case: a selector matches only a key that the label holds itself", () => {
	const loose: Record<string, string | undefined> = { worker: undefined };
	assert.equal(matchSelector(loose as Record<string, string>, {}), false);
	assert.equal(matchSelector({ constructor: "x" }, {}), false);
});
