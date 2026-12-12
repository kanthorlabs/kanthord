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

export interface ExecutionPlace {
	taskId: string;
	executionId: string;
}

export interface EvidencePlace extends ExecutionPlace {
	evidenceId: string;
}

export const taskDirectoryOf = (taskId: string): string => `task/${taskId}`;

export const executionDirectoryOf = (place: ExecutionPlace): string =>
	`${taskDirectoryOf(place.taskId)}/execution/${place.executionId}`;

export const evidenceDirectoryOf = (place: EvidencePlace): string =>
	`${executionDirectoryOf(place)}/evidence/${place.evidenceId}`;

export const recordFileOf = (directory: string): string =>
	`${directory}/${recordFile}`;

export const runtimeFileOf = (taskId: string): string =>
	`${taskDirectoryOf(taskId)}/${runtimeFile}`;

export const fileDirectoryOf = (place: ExecutionPlace): string =>
	`${executionDirectoryOf(place)}/${fileDirectory}`;

const fileScheme = "file:";
const fileLinkRoot = `${fileScheme}///`;

export const isFileLink = (text: string): boolean =>
	text.startsWith(fileScheme);

export const fileLinkOf = (place: string): string =>
	`${fileLinkRoot}${place.split("/").map(encodeURIComponent).join("/")}`;

const decodedOf = (part: string): string | undefined => {
	try {
		return decodeURIComponent(part);
	} catch {
		return undefined;
	}
};

export const partListOf = (link: string): (string | undefined)[] =>
	link.startsWith(fileLinkRoot)
		? link.slice(fileLinkRoot.length).split("/").map(decodedOf)
		: [undefined];

export const placeOf = (link: string): string => partListOf(link).join("/");

const linkTaskPosition = 1;
const linkExecutionPosition = 3;

export const linkTaskIdOf = (link: string): string | undefined =>
	partListOf(link)[linkTaskPosition];

export const linkExecutionIdOf = (link: string): string | undefined =>
	partListOf(link)[linkExecutionPosition];
