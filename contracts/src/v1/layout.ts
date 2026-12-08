export const tableList = ["task", "execution", "evidence"] as const;
export type Table = (typeof tableList)[number];

export const recordFile = "record.md";
export const runtimeFile = "runtime.json";
export const fileDirectory = "file";

export const nameListByTable: Record<Table, string[]> = {
	task: [recordFile, runtimeFile],
	execution: [recordFile, fileDirectory],
	evidence: [recordFile],
};

export const recordDirectoryOf = (table: Table, id: string): string =>
	`${table}/${id}`;

export const recordFileOf = (table: Table, id: string): string =>
	`${recordDirectoryOf(table, id)}/${recordFile}`;

export const runtimeFileOf = (taskId: string): string =>
	`${recordDirectoryOf("task", taskId)}/${runtimeFile}`;

export const fileDirectoryOf = (executionId: string): string =>
	`${recordDirectoryOf("execution", executionId)}/${fileDirectory}`;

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
