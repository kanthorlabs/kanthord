import { createHash } from "node:crypto";
import { cpSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { endOf, podman, type Run, repository, start } from "./agent.ts";
import { bashStepOf, configOf, doneStep } from "./client.ts";
import { writeJson } from "./evaluation.ts";
import { type HarborTask, harborTaskOf, writeImageFile } from "./harbor.ts";
import type { HeldSandbox, Step } from "./sandbox.ts";
import { writeStepOf } from "./scenario.ts";
import { completeLineListOf, partListOf, requestListOf } from "./transcript.ts";

export interface WriterSet {
	root: string;
	commit: string;
	imageFile: string;
}

export interface WriterSetParams {
	taskList: HarborTask[];
	digitTask?: HarborTask;
}

export interface Draft {
	criterion: string;
	verification: string[];
}

export interface WriterRunParams {
	set: WriterSet;
	client: string;
	directory: string;
	size: number;
}

export interface WritingFile {
	result: string;
	error?: string;
	started_at: number;
	ended_at: number;
	measurement?: WritingMeasurement;
}

export interface WritingLlm {
	cost: number;
	turn: number;
}

export interface WritingMeasurement {
	llm?: WritingLlm;
}

export interface WritingRecordFile {
	version: number;
	scenario: string;
	digest?: string;
	model: string;
	revision: string;
	writing: WritingFile[];
}

export interface FrontMatter {
	name: string;
	label: Record<string, string>;
	verification: string[];
}

export interface TreeEntry {
	path: string;
	modifiedAt: number;
	content: string;
}

export const writerCommand = join(repository, "evals", "src", "write.ts");
export const writerModel = "anthropic/claude-opus-5-5:high";
export const revisionName = "f1-r1";
export const keptCommand = "test -f README.md # the readme: stays as it is";
export const alignedCommand =
	'printf \'import assert from "node:assert/strict";\\nimport { sumAll } from "../src/sum-all.ts";\\nassert.equal(sumAll([1, 2, 3]), 6);\\n\' > test/written.test.ts && node test/written.test.ts';
export const goodDraft: Draft = {
	criterion:
		"`sum` of `src/sum.ts` keeps its behaviour. The change stays inside `src/`.",
	verification: [keptCommand, alignedCommand],
};

const nameConstant = "kanthord-deepswe-task-name";
const nameLength = 12;
const digitText = "0123456789";
const commitLength = 40;
const referenceFile = "solution/solution.patch";

const imageKindList = ["agent"];
const itemMark = "  - ";
const foldMark = "    ";

export const nameOf = (commit: string, id: string): string =>
	createHash("sha256")
		.update(`${nameConstant}:${commit}:${id}`)
		.digest("hex")
		.slice(0, nameLength);

const isDigitName = (name: string): boolean =>
	[...name].every((character) => digitText.includes(character));

const commitOf = (digitTask: HarborTask | undefined): string => {
	for (let counter = 0; ; counter += 1) {
		const commit = counter.toString(16).padStart(commitLength, "0");
		const isFound =
			digitTask === undefined || isDigitName(nameOf(commit, digitTask.id));
		if (isFound) {
			return commit;
		}
	}
};

export const makeWriterTaskList = async (
	directory: string,
	count: number,
): Promise<HarborTask[]> => {
	const taskList: HarborTask[] = [];
	for (let position = 0; position < count; position += 1) {
		taskList.push(await harborTaskOf(directory));
	}
	return taskList;
};

export const makeWriterSet = (
	directory: string,
	params: WriterSetParams,
): WriterSet => {
	const commit = commitOf(params.digitTask);
	const root = join(directory, "writer-set");
	for (const task of params.taskList) {
		cpSync(task.path, join(root, commit, "tasks", task.id), {
			recursive: true,
		});
	}
	const imageFile = join(directory, "writer-image.json");
	writeImageFile(imageFile, {
		commit,
		image: Object.fromEntries(
			params.taskList.map((task) => [task.id, task.digest]),
		),
	});
	return { root, commit, imageFile };
};

export const draftStepListOf = (draft: Draft): Step[] => [
	writeStepOf("criterion.md", `${draft.criterion}\n`),
	writeStepOf(
		"verification.txt",
		draft.verification.map((command) => `${command}\n`).join(""),
	),
	doneStep,
];

export const byteOrderMark = "\uFEFF";

export const markedDraftStepList: Step[] = [
	writeStepOf(
		"criterion.md",
		`${byteOrderMark}\r\n  ${goodDraft.criterion}  \r\n\r\n`,
	),
	writeStepOf(
		"verification.txt",
		`${byteOrderMark}${goodDraft.verification.map((command) => `  ${command}  \r\n\r\n`).join("")}`,
	),
	doneStep,
];

export const signalStep: Step = bashStepOf(
	"echo https://deepswe.datacurve.ai/data/tasks",
);

export const unappliedChange = [
	"diff --git a/src/missing.ts b/src/missing.ts",
	"--- a/src/missing.ts",
	"+++ b/src/missing.ts",
	"@@ -1 +1 @@",
	"-before",
	"+after",
	"",
].join("\n");

export const referencePathOf = (set: WriterSet, id: string): string =>
	join(set.root, set.commit, "tasks", id, referenceFile);

export const runWriter = (params: WriterRunParams): Promise<Run> =>
	endOf(
		start(writerCommand, [
			"--name",
			revisionName,
			"--size",
			String(params.size),
			"--client",
			params.client,
			"--directory",
			params.directory,
			"--commit",
			params.set.commit,
			"--root",
			params.set.root,
			"--image-file",
			params.set.imageFile,
		]),
	);

export const runWriterWithNoSet = (
	base: string,
	directory: string,
): Promise<Run> =>
	runWriter({
		set: {
			root: join(base, "missing"),
			commit: "1".repeat(commitLength),
			imageFile: join(base, "missing.json"),
		},
		client: writeJson(
			join(base, "client.json"),
			JSON.parse(configOf({ network: "kanthord-none", fake: "none" })),
		),
		directory,
		size: 1,
	});

export const drawOrderOf = async (
	set: WriterSet,
	count: number,
): Promise<string[]> => {
	const run = await endOf(
		start(join(repository, "evals", "src", "draw.ts"), [
			String(count),
			"--commit",
			set.commit,
			"--root",
			set.root,
		]),
	);
	return run.stdout.split("\n").filter((line) => line !== "");
};

export const taskDirectoryOf = (directory: string, id: string): string =>
	join(directory, revisionName, id);

export const writingRecordOf = (
	directory: string,
	id: string,
): WritingRecordFile =>
	JSON.parse(
		readFileSync(join(taskDirectoryOf(directory, id), "writing.json"), "utf8"),
	);

export const taskTextOf = (directory: string, id: string): string =>
	readFileSync(join(taskDirectoryOf(directory, id), "task.md"), "utf8");

export const digestOf = (text: string): string =>
	`sha256:${createHash("sha256").update(text).digest("hex")}`;

const scalarOf = (text: string): string =>
	text.startsWith('"') ? JSON.parse(text) : text;

export const frontMatterOf = (text: string): FrontMatter => {
	const lineList = text.split("\n");
	const end = lineList.indexOf("---", 1);
	const headList = lineList.slice(1, end);
	const nameLine = headList.find((line) => line.startsWith("name: ")) ?? "";
	const labelAt = headList.indexOf("label:");
	const verificationAt = headList.indexOf("verification:");
	const label: Record<string, string> = {};
	for (const line of headList.slice(labelAt + 1)) {
		if (!line.startsWith("  ") || line.startsWith(itemMark)) {
			break;
		}
		const [key = "", value = ""] = line.trim().split(": ");
		label[key] = scalarOf(value);
	}
	const verification: string[] = [];
	for (const line of headList.slice(verificationAt + 1)) {
		if (line.startsWith(itemMark)) {
			verification.push(line.slice(itemMark.length));
			continue;
		}
		if (!line.startsWith(foldMark)) {
			break;
		}
		const last = verification.pop() ?? "";
		verification.push(`${last} ${line.trim()}`);
	}
	return {
		name: scalarOf(nameLine.slice("name: ".length)),
		label,
		verification: verification.map(scalarOf),
	};
};

export const sectionOf = (text: string, heading: string): string => {
	const start = text.indexOf(`## ${heading}\n`);
	const rest = text.slice(start + heading.length + 4);
	const end = rest.indexOf("\n## ");
	return (end === -1 ? rest : rest.slice(0, end)).trim();
};

export const eventCostOf = (path: string): number =>
	completeLineListOf(readFileSync(path, "utf8"))
		.map((line) => JSON.parse(line))
		.filter((line) => line.type === "turn_end")
		.reduce(
			(total, line) => total + (line.message?.usage?.cost?.total ?? 0),
			0,
		);

export const treeOf = (directory: string): TreeEntry[] =>
	readdirSync(directory, { recursive: true, withFileTypes: true })
		.filter((entry) => entry.isFile())
		.map((entry) => {
			const path = join(entry.parentPath, entry.name);
			return {
				path: relative(directory, path),
				modifiedAt: statSync(path).mtimeMs,
				content: readFileSync(path, "utf8"),
			};
		})
		.sort((first, second) => (first.path < second.path ? -1 : 1));

export const removeWriterImage = async (
	taskList: HarborTask[],
): Promise<void> => {
	const nameList = taskList.flatMap((task) => [
		task.image,
		...imageKindList.map((kind) => `kanthord-format-${task.id}-${kind}`),
	]);
	if (nameList.length > 0) {
		await podman(["rmi", "--force", "--ignore", ...nameList]);
	}
};

export const promptListOf = (sandbox: HeldSandbox): string[] =>
	requestListOf(sandbox).map((request) =>
		partListOf({
			...request,
			messageList: request.messageList.filter(
				(message) => message.role === "user",
			),
		})
			.slice(0, 1)
			.map((part) => part.text)
			.join(""),
	);
