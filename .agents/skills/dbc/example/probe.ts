import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { readDirectory } from "../../../../contracts/src/v1/directory.ts";
import { matchSelector } from "../../../../contracts/src/v1/label.ts";
import { parseRepository } from "../../../../contracts/src/v1/repository.ts";
import {
	type Clause,
	copyOf,
	fileListOf,
	fileOf,
	type Probe,
	replaceIn,
	runCommand,
} from "../script/probe.ts";

interface Answer {
	git: boolean;
	parser: boolean;
}

const repository = resolve(import.meta.dirname, "..", "..", "..", "..");
const sliceDocument = ".agents/plans/kanthord/1-file-based-contract.md";
const command = join(repository, "contracts", "src", "command.ts");
const retried = join(repository, "contracts", "example", "retried");

const isAccepted = (position: string): boolean => {
	try {
		parseRepository(`git@github.com:user/repo.git#${position}`);
		return true;
	} catch {
		return false;
	}
};

const answerOf = (position: string): Answer => ({
	git:
		spawnSync("git", ["check-ref-format", `refs/heads/${position}`]).status ===
		0,
	parser: isAccepted(position),
});

const isSameAnswer = (value: unknown): boolean => {
	const answer = value as Answer;
	return answer.git === answer.parser;
};

const positionProbeList: Probe[] = ["main", "feature/x", "a..b", "x.lock"].map(
	(position) => ({
		name: `git check-ref-format and our parser give one answer for the position ${JSON.stringify(position)}`,
		way: "rewrite",
		expected: "returned",
		run: () => answerOf(position),
		judge: isSameAnswer,
	}),
);

const endLinePrefix = "ended_at: ";

const endLineOf = (record: string): string => {
	const line = readFileSync(record, "utf8")
		.split("\n")
		.find((each) => each.startsWith(endLinePrefix));
	return line === undefined ? endLinePrefix : `${line}\n`;
};

const measurementStart = "measurement:\n";
const frontmatterEnd = "---\n";

const measurementOf = (record: string): string => {
	const text = readFileSync(record, "utf8");
	const start = text.indexOf(measurementStart);
	return start === -1
		? measurementStart
		: text.slice(start, text.indexOf(frontmatterEnd, start));
};

const readWithTwoRunning = (): unknown => {
	const directory = copyOf(retried);
	const recordDirectoryList = fileListOf(
		join(fileOf(join(directory, "task"), "task_"), "execution"),
		"execution_",
	);
	for (const recordDirectory of recordDirectoryList) {
		const record = join(recordDirectory, "record.md");
		replaceIn(record, { from: endLineOf(record), to: "" });
		replaceIn(record, { from: measurementOf(record), to: "" });
	}
	return readDirectory(directory);
};

export const clauseList: Clause[] = [
	{
		operation: "readDirectory",
		kind: "invariant",
		statement: "At most one execution of a task runs at a time.",
		basis: "stated",
		source: sliceDocument,
		quote: "At most one execution of a task runs at a time.",
		probeList: [
			{
				name: "the example `retried` as it is",
				way: "control",
				expected: "returned",
				run: () => readDirectory(retried),
			},
			{
				name: "the example `retried` with no `ended_at` in both executions",
				way: "order",
				expected: "refused",
				run: readWithTwoRunning,
			},
		],
	},
	{
		operation: "parseRepository",
		kind: "precondition",
		statement: "The position follows the rules of a Git reference name.",
		basis: "stated",
		source: sliceDocument,
		quote: "It follows the rules of a Git reference name.",
		probeList: positionProbeList,
	},
	{
		operation: "validate",
		kind: "precondition",
		statement: "An unknown subcommand gets the usage text.",
		basis: "implied",
		source:
			"A harness reads the exit code of a command. It must tell a usage error from a refused directory.",
		probeList: [
			{
				name: "the subcommand `remove`",
				way: "machine",
				expected: "refused",
				run: () => runCommand(command, ["remove", retried]),
				judge: (codeList) => JSON.stringify(codeList) === '["usage"]',
			},
		],
	},
	{
		operation: "matchSelector",
		kind: "postcondition",
		statement: "An empty selector matches every task.",
		basis: "stated",
		source: sliceDocument,
		quote: "An empty selector matches every task.",
		probeList: [
			{
				name: "an empty selector against an empty label",
				way: "limit",
				expected: "returned",
				run: () => matchSelector({}, {}),
				judge: (value) => value === true,
			},
		],
	},
];
