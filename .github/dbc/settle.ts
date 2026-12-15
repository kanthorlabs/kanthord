import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import {
	digit,
	hasText,
	isEvery,
	isSingleLine,
	lowerLetter,
} from "../../contracts/src/text.ts";
import {
	findingDirectory,
	lineListOf,
	stateDirectory,
	statusPrefix,
	WeeklyError,
} from "./finding.ts";

interface SettledText {
	file: string;
	text: string;
}

const probeDirectory = join(stateDirectory, "dbc");
const readmeFile = join(findingDirectory, "README.md");
const settledFile = join(".github", "dbc", "settled.json");
const cellSeparator = "|";
const idSeparator = "-";

const Day = z.iso.date();

const findingPrefix = "F";
const findingSuffix = ".md";
const slugCharacter = `${lowerLetter}${digit}${idSeparator}`;

const isSlug = (text: string): boolean =>
	text !== "" && isEvery(text, slugCharacter);

const isFindingFile = (name: string): boolean => {
	const stem = name.slice(findingPrefix.length, -findingSuffix.length);
	const dash = stem.indexOf(idSeparator);
	return (
		name.startsWith(findingPrefix) &&
		name.endsWith(findingSuffix) &&
		dash > 0 &&
		isEvery(stem.slice(0, dash), digit) &&
		isSlug(stem.slice(dash + 1))
	);
};

const Reason = z.string().refine((text) => hasText(text) && isSingleLine(text));

const SettledFinding = z.strictObject({
	file: z.string().refine(isFindingFile),
	status: z.enum(["fixed", "accepted"]),
	date: Day,
	reason: Reason,
});
type SettledFinding = z.infer<typeof SettledFinding>;

const RetiredProbe = z.strictObject({
	name: z.string().refine(isSlug),
	date: Day,
	reason: Reason,
});

const isUnique = (nameList: string[]): boolean =>
	new Set(nameList).size === nameList.length;

const Settled = z.strictObject({
	findingList: z
		.array(SettledFinding)
		.refine((list) => isUnique(list.map((item) => item.file))),
	retiredProbeList: z
		.array(RetiredProbe)
		.refine((list) => isUnique(list.map((item) => item.name))),
});
type Settled = z.infer<typeof Settled>;

const emptySettled: Settled = { findingList: [], retiredProbeList: [] };

const jsonOf = (text: string): unknown => {
	try {
		return JSON.parse(text);
	} catch {
		return undefined;
	}
};

export const settledOf = (): Settled => {
	if (!existsSync(settledFile)) {
		return emptySettled;
	}
	const parsed = Settled.safeParse(jsonOf(readFileSync(settledFile, "utf8")));
	if (!parsed.success) {
		throw new WeeklyError("error.weekly.settled.invalid", {
			detail: {
				file: settledFile,
				path: parsed.error.issues.map((issue) => issue.path.join(".")),
			},
		});
	}
	return parsed.data;
};

const statusLineOf = (finding: SettledFinding): string =>
	`${statusPrefix} ${finding.status}, ${finding.date}, ${finding.reason}`;

const settledTextOf = (finding: SettledFinding): SettledText => {
	const file = join(findingDirectory, finding.file);
	if (!existsSync(file)) {
		throw new WeeklyError("error.weekly.settled.unknown_finding", {
			detail: { file: finding.file },
		});
	}
	const lineList = lineListOf(finding.file);
	const position = lineList.findIndex((line) => line.startsWith(statusPrefix));
	if (position === -1) {
		throw new WeeklyError("error.weekly.settled.status_missing", {
			detail: { file: finding.file },
		});
	}
	lineList[position] = statusLineOf(finding);
	return { file, text: lineList.join("\n") };
};

const rowPrefixOf = (finding: SettledFinding): string =>
	`${cellSeparator} ${finding.file.slice(0, finding.file.indexOf(idSeparator))} ${cellSeparator}`;

const settledRowOf = (line: string, finding: SettledFinding): string => {
	const row = line.trimEnd();
	const cellText = row.endsWith(cellSeparator)
		? row.slice(0, -cellSeparator.length)
		: row;
	const cellList = cellText.split(cellSeparator);
	cellList[cellList.length - 1] = ` ${finding.status} `;
	return `${cellList.join(cellSeparator)}${cellSeparator}`;
};

const settleReadme = (findingList: SettledFinding[]): void => {
	if (!existsSync(readmeFile)) {
		return;
	}
	const lineList = readFileSync(readmeFile, "utf8")
		.split("\n")
		.map((line) => {
			const finding = findingList.find((item) =>
				line.startsWith(rowPrefixOf(item)),
			);
			return finding === undefined ? line : settledRowOf(line, finding);
		});
	writeFileSync(readmeFile, lineList.join("\n"));
};

export const settle = (settled: Settled): void => {
	const textList = settled.findingList.map(settledTextOf);
	for (const item of textList) {
		writeFileSync(item.file, item.text);
	}
	settleReadme(settled.findingList);
	for (const probe of settled.retiredProbeList) {
		rmSync(join(probeDirectory, probe.name), { recursive: true, force: true });
	}
	console.log(
		`Settled ${settled.findingList.length} findings and retired ${settled.retiredProbeList.length} probes, as ${settledFile} says.`,
	);
};
