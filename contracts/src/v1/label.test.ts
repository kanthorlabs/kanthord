import assert from "node:assert/strict";
import { test } from "node:test";
import { Label, matchSelector } from "./label.ts";

const label = { worker: "coder", language: "typescript", tier: "backend" };

test("a selector matches when the label holds every pair", () => {
	assert.equal(matchSelector({ worker: "coder" }, label), true);
	assert.equal(
		matchSelector({ worker: "coder", language: "typescript" }, label),
		true,
	);
	assert.equal(matchSelector(label, label), true);
});

test("an empty selector matches every label", () => {
	assert.equal(matchSelector({}, label), true);
	assert.equal(matchSelector({}, {}), true);
});

test("a selector does not match a different value", () => {
	assert.equal(matchSelector({ worker: "examine" }, label), false);
	assert.equal(matchSelector({ worker: "Coder" }, label), false);
	assert.equal(
		matchSelector({ worker: "coder", language: "go" }, label),
		false,
	);
});

test("a selector does not match a key that the label lacks", () => {
	assert.equal(matchSelector({ worker: "coder", region: "eu" }, label), false);
	assert.equal(matchSelector({ ...label, region: "eu" }, label), false);
	assert.equal(matchSelector({ worker: "coder" }, {}), false);
});

test("a label follows the syntax of Kubernetes", () => {
	const validList = [
		{ worker: "coder" },
		{ "kanthord.io/worker": "coder" },
		{ tier: "" },
		{ "app.kubernetes.io/name": "my-app_1.0" },
	];
	const invalidList = [
		{ "co der": "x" },
		{ "-worker": "x" },
		{ worker: "co der" },
		{ worker: "coder-" },
		{ "a/b/c": "x" },
		{ worker: "x".repeat(64) },
	];
	for (const valid of validList) {
		assert.equal(Label.safeParse(valid).success, true, JSON.stringify(valid));
	}
	for (const invalid of invalidList) {
		assert.equal(
			Label.safeParse(invalid).success,
			false,
			JSON.stringify(invalid),
		);
	}
});
