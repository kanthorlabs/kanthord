import { z } from "zod";
import { Text } from "../text.ts";

export const tableList = ["task", "execution", "evidence"] as const;
export type Table = (typeof tableList)[number];

export const recordFile = "record.md";
export const runtimeFile = "runtime.json";
export const fileDirectory = "file";

export const nameListByTable: Record<Table, string[]> = {
	task: [recordFile, runtimeFile, "execution"],
	execution: [recordFile, fileDirectory, "evidence"],
	evidence: [recordFile],
};

const ExecutionPlace = z.object({
	taskId: z.string(),
	executionId: z.string(),
});
export type ExecutionPlace = z.infer<typeof ExecutionPlace>;

const EvidencePlace = ExecutionPlace.extend({
	evidenceId: z.string(),
});
export type EvidencePlace = z.infer<typeof EvidencePlace>;

export const taskDirectoryOf = (taskId: string): string =>
	`task/${z.parse(Text, taskId)}`;

export const executionDirectoryOf = (place: ExecutionPlace): string => {
	const input = z.parse(ExecutionPlace, place);
	return `${taskDirectoryOf(input.taskId)}/execution/${input.executionId}`;
};

export const evidenceDirectoryOf = (place: EvidencePlace): string => {
	const input = z.parse(EvidencePlace, place);
	return `${executionDirectoryOf(input)}/evidence/${input.evidenceId}`;
};

export const recordFileOf = (directory: string): string =>
	`${z.parse(Text, directory)}/${recordFile}`;

export const runtimeFileOf = (taskId: string): string =>
	`${taskDirectoryOf(z.parse(Text, taskId))}/${runtimeFile}`;

export const fileDirectoryOf = (place: ExecutionPlace): string =>
	`${executionDirectoryOf(z.parse(ExecutionPlace, place))}/${fileDirectory}`;

const fileScheme = "file:";
const fileLinkRoot = `${fileScheme}///`;

export const isFileLink = (text: string): boolean =>
	z.parse(Text, text).startsWith(fileScheme);

export const fileLinkOf = (place: string): string =>
	`${fileLinkRoot}${z.parse(Text, place).split("/").map(encodeURIComponent).join("/")}`;

const decodedOf = (part: string): string | undefined => {
	try {
		return decodeURIComponent(part);
	} catch {
		return undefined;
	}
};

export const partListOf = (link: string): (string | undefined)[] => {
	const input = z.parse(Text, link);
	return input.startsWith(fileLinkRoot)
		? input.slice(fileLinkRoot.length).split("/").map(decodedOf)
		: [undefined];
};

export const placeOf = (link: string): string =>
	partListOf(z.parse(Text, link)).join("/");

const linkExecutionPosition = 3;

export const linkExecutionIdOf = (link: string): string | undefined =>
	partListOf(z.parse(Text, link))[linkExecutionPosition];
