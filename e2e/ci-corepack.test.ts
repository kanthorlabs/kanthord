import assert from "node:assert/strict";
import { resolve } from "node:path";
import { test } from "node:test";
import { readText } from "./support/hook.ts";
import { runStaticCheck } from "./support/repository.ts";
import { listPlace, workflow, writeWorkflow } from "./support/workflow.ts";

const ourText = await readText(resolve(import.meta.dirname, ".."), workflow);

const exact = "npm install --global corepack@0.35.0 && corepack enable";

test("accepts our workflow, a comment with corepack and the exact line", async () => {
	const result = await runStaticCheck({
		[workflow]: ourText,
		".github/workflows/case.yml": writeWorkflow([
			"      # corepack enable",
			"      #corepack@latest",
			`      - run: ${exact}`,
			"      - name: Enable Corepack",
			`        run: ${exact}`,
			"      - run: |",
			`          ${exact}`,
			"      - run: npm install --global corepack@10.0.12 && corepack enable",
		]),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses every other line with corepack, with its place", async () => {
	const stepList = [
		"      - run: corepack enable",
		"      - run: npm install --global corepack@latest && corepack enable",
		"      - run: npm install --global corepack@^0.35.0 && corepack enable",
		"      - run: npm install --global corepack@0.35 && corepack enable",
		"      - run: npm install --global corepack@0x35x0 && corepack enable",
		"      - run: npm install --global corepack && corepack enable",
		"      - run: npm install --global  corepack@0.35.0 && corepack enable",
		"      - run: npm install --global corepack@0.35.0",
		"      - run: corepack prepare pnpm@latest --activate",
		`      - run: ${exact} && corepack prepare pnpm@latest --activate`,
		`      - run: ${exact} # pinned`,
		`      - run: "${exact}"`,
		`      -  run: ${exact}`,
		"      - name: corepack",
	];
	const result = await runStaticCheck({ [workflow]: writeWorkflow(stepList) });
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPlace(result.output),
		stepList.map((_, index) => `${workflow}:${index + 9}`).sort(),
		result.output,
	);
});
