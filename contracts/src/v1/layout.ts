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
