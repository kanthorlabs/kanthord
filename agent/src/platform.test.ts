import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { KanthordError } from "@kanthord/contracts/src/error.ts";
import { ContainerPlatformParams } from "@kanthord/contracts/src/v1/agent.ts";
import {
	coderOutputDefinition,
	OutputErrorCode,
} from "@kanthord/contracts/src/v1/output.ts";
import { PlatformParams } from "@kanthord/contracts/src/v1/platform.ts";
import { ContainerPlatform } from "./platform.ts";

const commit = "a".repeat(40);

const withDirectory = (use: (directory: string) => void): void => {
	const directory = mkdtempSync(join(tmpdir(), "kanthord-platform-"));
	try {
		use(directory);
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
};

test("happy case: a platform with an output directory gives an agent with an output definition", () => {
	withDirectory((directory) => {
		const platform = new ContainerPlatform({
			directory,
			session: directory,
			mounts: [],
			output: directory,
		});
		assert.ok(platform.agent({ output: coderOutputDefinition }));
	});
});

test("edge case: a platform with no output directory refuses an agent with an output definition with error.output.file.missing", () => {
	withDirectory((directory) => {
		const platform = new ContainerPlatform({
			directory,
			session: directory,
			mounts: [],
		});
		assert.throws(
			() => platform.agent({ output: coderOutputDefinition }),
			(error: unknown) =>
				error instanceof KanthordError &&
				error.code === OutputErrorCode.fileMissing,
		);
		assert.ok(platform.agent({}));
	});
});

test("edge case: the repository copy and the output directory follow the rule of PlatformParams in ContainerPlatformParams", () => {
	const base = {
		name: "execution-01m97xeyra9d1b7d0jv2y94546",
		directory: "/work",
		session: "/session",
	};
	const caseList = [
		{ repository: { copy: "copy.git", commit }, output: "/output" },
		{ repository: { copy: " /copy.git", commit }, output: "/output" },
		{ repository: { copy: "/copy.git", commit }, output: "output" },
		{ repository: { copy: "/copy.git", commit }, output: "/a/../output" },
	];
	for (const item of caseList) {
		const value = { ...base, ...item };
		assert.equal(PlatformParams.safeParse(value).success, false);
		assert.equal(
			ContainerPlatformParams.safeParse({ ...value, mounts: [] }).success,
			false,
			JSON.stringify(item),
		);
	}
});
