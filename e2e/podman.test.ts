import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { z } from "zod";

const repository = resolve(import.meta.dirname, "..");

const Release = z.strictObject({
	version: z.string().min(1),
	commit: z.string().length(40),
});

test("happy case: the troubleshooting note recommends the Podman that the checks build", () => {
	const release = Release.parse(
		JSON.parse(
			readFileSync(
				join(repository, ".github", "actions", "podman", "release.json"),
				"utf8",
			),
		),
	);
	const note = readFileSync(
		join(repository, "docs", "troubleshooting.md"),
		"utf8",
	);
	assert.ok(note.includes(`Podman ${release.version}`), release.version);
});
