import assert from "node:assert/strict";
import { test } from "node:test";
import { idOf, newId } from "./id.ts";

const Id = idOf("task");

test("a new id has the form of its entity", () => {
	assert.equal(Id.safeParse(newId("task")).success, true);
	assert.equal(idOf("evidence").safeParse(newId("task")).success, false);
});

test("an id with a malformed ULID is refused", () => {
	const refusedList = [
		"task_01m981gb8re1mzat152cfpm7zz",
		"task_01M981GB8RE1MZAT152CFPM7ZI",
		"task_01M981GB8RE1MZAT152CFPM7Z",
		"task_81M981GB8RE1MZAT152CFPM7ZZ",
		"task_01M981GB8RE1MZAT152CFPM7ZZZ",
		"task01M981GB8RE1MZAT152CFPM7ZZ",
		"01M981GB8RE1MZAT152CFPM7ZZ",
	];
	assert.equal(Id.safeParse("task_01M981GB8RE1MZAT152CFPM7ZZ").success, true);
	for (const refused of refusedList) {
		assert.equal(Id.safeParse(refused).success, false, refused);
	}
});
