import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { z } from "zod";

const skillDirectory = resolve(import.meta.dirname, "..", ".agents", "skills");

const Frontmatter = z.strictObject({
	name: z
		.string()
		.max(64)
		.regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
	description: z.string().min(1).max(1024),
});

const frontmatterOf = (content: string): Record<string, string> => {
	const block = /^---\n([\s\S]*?)\n---\n/.exec(content);
	assert.ok(block, "SKILL.md starts with a frontmatter block");
	return Object.fromEntries(
		(block[1] ?? "").split("\n").map((line) => {
			const separator = line.indexOf(":");
			return [line.slice(0, separator), line.slice(separator + 1).trim()];
		}),
	);
};

const skillList = readdirSync(skillDirectory, { withFileTypes: true })
	.filter((entry) => entry.isDirectory())
	.map((entry) => entry.name);

test("happy case: every skill has a valid frontmatter", () => {
	for (const skill of skillList) {
		const content = readFileSync(
			join(skillDirectory, skill, "SKILL.md"),
			"utf8",
		);
		const frontmatter = Frontmatter.parse(frontmatterOf(content));
		assert.equal(frontmatter.name, skill);
	}
});
