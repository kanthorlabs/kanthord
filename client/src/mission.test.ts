import assert from "node:assert/strict";
import {
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { KanthordError } from "@kanthord/contracts/src/error.ts";
import type { Execution } from "@kanthord/contracts/src/v1/execution.ts";
import { MissionErrorCode } from "@kanthord/contracts/src/v1/mission.ts";
import { FileMission } from "./mission.ts";

interface Opened {
	directory: string;
	mission: FileMission;
	execution: Execution;
}

interface FileCase {
	pathname: string;
	text: string;
}

const taskId = "task_01M97XEYRA9D1B7D0JV2Y94541";
const workerId = "worker_01M97XEYRA9D1B7D0JV2Y94549";

const taskRecord = [
	"---",
	"version: 1",
	`id: ${taskId}`,
	"name: Task",
	"label:",
	"  worker: coder",
	"verification: []",
	"---",
	"",
	"## Requirement",
	"",
	"Write the files.",
	"",
	"## Criterion",
	"",
	"Each file is linked once.",
	"",
].join("\n");

const withOpened = async (use: (opened: Opened) => Promise<void>) => {
	const directory = mkdtempSync(join(tmpdir(), "kanthord-mission-"));
	try {
		const task = join(directory, "root", "task", taskId);
		mkdirSync(task, { recursive: true });
		writeFileSync(join(task, "record.md"), taskRecord);
		writeFileSync(
			join(task, "runtime.json"),
			`${JSON.stringify({ version: 1, status: 1 })}\n`,
		);
		const mission = new FileMission({
			root: join(directory, "root"),
			workerId,
		});
		await mission.acquire({ worker: "coder" });
		const execution = await mission.execution.open({
			taskId,
			platform: "container",
		});
		await use({ directory, mission, execution });
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
};

const add = async (opened: Opened, item: FileCase): Promise<void> => {
	const source = join(
		opened.directory,
		`source-${readdirSync(opened.directory).length}`,
	);
	writeFileSync(source, item.text);
	await opened.mission.evidence.add({
		executionId: opened.execution.id,
		name: item.pathname,
		file: { source, pathname: item.pathname },
	});
};

const fileOf = (opened: Opened, pathname: string): string =>
	readFileSync(
		join(
			opened.directory,
			"root",
			"execution",
			opened.execution.id,
			"file",
			pathname,
		),
		"utf8",
	);

const evidenceCountOf = (opened: Opened): number =>
	readdirSync(join(opened.directory, "root", "evidence")).length;

test("happy case: each evidence keeps the file that it links", async () => {
	await withOpened(async (opened) => {
		const caseList: FileCase[] = [
			{ pathname: "first.txt", text: "first\n" },
			{ pathname: "folder/second.txt", text: "second\n" },
		];
		for (const item of caseList) {
			await add(opened, item);
		}
		for (const item of caseList) {
			assert.equal(fileOf(opened, item.pathname), item.text);
		}
		assert.equal(evidenceCountOf(opened), caseList.length);
	});
});

test("edge case: a pathname that an evidence of the execution already holds, below its file or above it, is refused with error.mission.input.invalid and the linked file stays", async () => {
	await withOpened(async (opened) => {
		await add(opened, { pathname: "first.txt", text: "first\n" });
		await add(opened, { pathname: "folder/second.txt", text: "second\n" });
		for (const pathname of ["first.txt", "first.txt/inner.txt", "folder"]) {
			await assert.rejects(
				add(opened, { pathname, text: "other\n" }),
				(error: unknown) =>
					error instanceof KanthordError &&
					error.code === MissionErrorCode.inputInvalid &&
					JSON.stringify(error.detail) ===
						JSON.stringify({ path: ["file", "pathname"] }),
				pathname,
			);
		}
		assert.equal(fileOf(opened, "first.txt"), "first\n");
		assert.equal(fileOf(opened, "folder/second.txt"), "second\n");
		assert.equal(evidenceCountOf(opened), 2);
	});
});
