import { spawnSync } from "node:child_process";
import {
	cpSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";

export class ProbeError extends Error {}

export class Refusal extends Error {
	readonly codeList: string[];

	constructor(codeList: string[]) {
		super(codeList.join(", "));
		this.codeList = codeList;
	}
}

export class Crash extends Error {}

export interface Replacement {
	from: string;
	to: string;
}

const codePrefix = "error.";
const usageCode = "usage";
const usageExitCode = 2;
const copyList: string[] = [];

const isFunction = (value: unknown): boolean => typeof value === "function";

const Run = z.custom<() => unknown>(isFunction);

const Judge = z.custom<(value: unknown) => boolean>(isFunction);

export const kindList = ["precondition", "postcondition", "invariant"] as const;

export const wayList = [
	"control",
	"form",
	"rewrite",
	"door",
	"pair",
	"order",
	"moment",
	"example",
	"machine",
	"limit",
	"key",
	"unlisted",
] as const;

export const Probe = z.strictObject({
	name: z.string().min(1),
	way: z.enum(wayList),
	expected: z.enum(["returned", "refused"]),
	run: Run,
	judge: Judge.optional(),
});
export type Probe = z.infer<typeof Probe>;

export const Clause = z
	.strictObject({
		operation: z.string().min(1),
		kind: z.enum(kindList),
		statement: z.string().min(1),
		basis: z.enum(["stated", "implied"]),
		source: z.string().min(1),
		quote: z.string().min(1).optional(),
		probeList: z.array(Probe).min(1),
	})
	.refine(
		(clause) => clause.basis === "implied" || clause.quote !== undefined,
		{
			message: "A stated clause holds the quote of its source.",
			path: ["quote"],
		},
	);
export type Clause = z.infer<typeof Clause>;

const removeCopyList = (): void => {
	for (const directory of copyList) {
		rmSync(directory, { recursive: true, force: true });
	}
};

process.once("exit", removeCopyList);

export const copyOf = (source: string): string => {
	const directory = mkdtempSync(join(tmpdir(), "kanthord-dbc-"));
	copyList.push(directory);
	cpSync(source, directory, { recursive: true });
	return directory;
};

export const emptyDirectory = (): string => {
	const directory = mkdtempSync(join(tmpdir(), "kanthord-dbc-"));
	copyList.push(directory);
	return directory;
};

export const fileListOf = (directory: string, prefix: string): string[] => {
	const fileList = readdirSync(directory)
		.filter((name) => name.startsWith(prefix))
		.sort()
		.map((name) => join(directory, name));
	if (fileList.length === 0) {
		throw new ProbeError(
			`${directory} holds no file that starts with ${prefix}`,
		);
	}
	return fileList;
};

export const fileOf = (directory: string, prefix: string): string =>
	fileListOf(directory, prefix)[0] ?? "";

export const replaceIn = (file: string, replacement: Replacement): void => {
	const text = readFileSync(file, "utf8");
	if (!text.includes(replacement.from)) {
		throw new ProbeError(`${file} does not hold ${replacement.from}`);
	}
	writeFileSync(file, text.replace(replacement.from, replacement.to));
};

const codeOf = (line: string): string | undefined =>
	line.split(" ").find((word) => word.startsWith(codePrefix));

export const runCommand = (file: string, argumentList: string[]): string => {
	const run = spawnSync("node", [file, ...argumentList], { encoding: "utf8" });
	const lineList = run.stderr.split("\n").filter((line) => line !== "");
	const codeList = lineList.flatMap((line) => codeOf(line) ?? []);
	if (run.status === 0) {
		return `${run.stdout}${run.stderr}`;
	}
	if (run.status === usageExitCode) {
		throw new Refusal([usageCode]);
	}
	if (lineList.length > 0 && codeList.length === lineList.length) {
		throw new Refusal(codeList);
	}
	throw new Crash(`exit ${run.status}: ${lineList[0] ?? ""}`);
};
