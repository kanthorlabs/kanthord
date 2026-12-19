import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { z } from "zod";

const repository = resolve(import.meta.dirname, "..");

const Version = z.string().min(1);

const Helper = z.strictObject({
	version: Version,
	sha256: z.string().length(64),
});

const Release = z.strictObject({
	podman: z.strictObject({ version: Version, commit: z.string().length(40) }),
	netavark: Helper,
	aardvark: Helper,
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
	assert.ok(
		note.includes(`Podman ${release.podman.version}`),
		release.podman.version,
	);
});
