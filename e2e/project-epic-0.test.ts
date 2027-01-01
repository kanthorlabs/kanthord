import assert from "node:assert/strict";
import { test } from "node:test";
import {
	epicId,
	epicRecord,
	epicState,
	showProject,
	showProjectList,
	writeStoredProject,
} from "./support/project-store.ts";
import { createInstance } from "./support/remote.ts";

const printed = {
	version: 1,
	id: epicId,
	name: "skeleton",
	title: "Skeleton",
	objective: "A program refuses a bad change, so no reader has to find it.",
	key_results: [
		"`kanthord --version` prints the version, and an unknown command ends with its error code and exit code.",
		"Every check listed in section 2 of `AGENTS.md` refuses a bad example and accepts a good one.",
		"A commit that breaks a check is refused without anyone starting the check.",
	],
	state: {
		status: "started",
		bindings: {
			repository: [
				{
					name: "kanthord",
					repository: "kanthorlabs/kanthord",
					ref_base: "main",
					setup: ["pnpm install --frozen-lockfile"],
					regression: { check: "node --run check" },
				},
			],
			llm: [{ name: "sonnet", model: "anthropic/claude-sonnet-5-6:high" }],
		},
		updated_at: 1798210783355,
	},
	tasks: [],
};

test("shows and lists the project of epic 0", async () => {
	await using home = await createInstance();
	await writeStoredProject(home.path, epicId, {
		record: epicRecord,
		state: epicState,
	});

	const shown = await showProject(home.path, "skeleton");
	const listed = await showProjectList(home.path);

	for (const result of [shown, listed]) {
		assert.equal(result.status, 0, result.stderr);
		assert.equal(result.stderr, "");
		assert.equal(result.stdout, `${JSON.stringify(printed)}\n`);
	}
});
