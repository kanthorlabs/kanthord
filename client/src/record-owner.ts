import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { mapInParallel } from "@kanthord/contracts/src/parallel.ts";
import type {
	DirectoryPart,
	DirectoryResult,
} from "@kanthord/contracts/src/v1/directory.ts";
import { evidenceDefinition } from "@kanthord/contracts/src/v1/evidence.ts";
import { executionDefinition } from "@kanthord/contracts/src/v1/execution.ts";
import { idOf } from "@kanthord/contracts/src/v1/id.ts";
import { recordFileOf } from "@kanthord/contracts/src/v1/layout.ts";
import { readRecord } from "@kanthord/contracts/src/v1/record.ts";

type OwnedTable = "execution" | "evidence";

interface OwnerRead {
	owner: string;
	isSure: boolean;
}

interface RecordName {
	table: OwnedTable;
	name: string;
}

interface OwnerKey {
	key: string;
	entity: string;
}

const unknownOwner = "";
const frontmatterMark = "---";
const lineFeed = "\n";
const quoteList = ["'", '"'];

const ownerKeyByTable: Record<OwnedTable, OwnerKey> = {
	execution: { key: "task_id", entity: "task" },
	evidence: { key: "execution_id", entity: "execution" },
};

const unknownRead: OwnerRead = { owner: unknownOwner, isSure: false };

const strictOwnerOf = (table: OwnedTable, text: string): string =>
	table === "execution"
		? readRecord(executionDefinition, text).task_id
		: readRecord(evidenceDefinition, text).execution_id;

const unquotedOf = (text: string): string =>
	quoteList.some(
		(quote) =>
			text.length > 1 && text.startsWith(quote) && text.endsWith(quote),
	)
		? text.slice(1, -1)
		: text;

const frontmatterLineListOf = (text: string): string[] => {
	const lineList = text.split(lineFeed).map((line) => line.trimEnd());
	const end = lineList.indexOf(frontmatterMark, 1);
	return lineList[0] === frontmatterMark && end !== -1
		? lineList.slice(1, end)
		: [];
};

const looseOwnerOf = (table: OwnedTable, text: string): string => {
	const ownerKey = ownerKeyByTable[table];
	const prefix = `${ownerKey.key}:`;
	const value = frontmatterLineListOf(text)
		.find((line) => line.startsWith(prefix))
		?.slice(prefix.length)
		.trim();
	const parsed = idOf(ownerKey.entity).safeParse(unquotedOf(value ?? ""));
	return parsed.success ? parsed.data : unknownOwner;
};

const readOwner = async (
	root: string,
	recordName: RecordName,
): Promise<OwnerRead> => {
	const text = await readFile(
		join(root, recordFileOf(recordName.table, recordName.name)),
		"utf8",
	).catch(() => undefined);
	if (text === undefined) {
		return unknownRead;
	}
	try {
		return { owner: strictOwnerOf(recordName.table, text), isSure: true };
	} catch {
		return { owner: looseOwnerOf(recordName.table, text), isSure: false };
	}
};

const nameListOf = async (
	root: string,
	table: OwnedTable,
): Promise<string[]> => {
	try {
		return (await readdir(join(root, table))).filter((name) =>
			name.startsWith(`${table}_`),
		);
	} catch {
		return [];
	}
};

const ownedNameListOf = (
	ownerByName: Map<string, string>,
	ownerList: string[],
): string[] =>
	[...ownerByName]
		.filter(([, owner]) => owner === unknownOwner || ownerList.includes(owner))
		.map(([name]) => name)
		.sort();

export class RecordOwner {
	readonly #root: string;
	readonly #sureByTable: Record<OwnedTable, Map<string, string>> = {
		execution: new Map(),
		evidence: new Map(),
	};

	constructor(root: string) {
		this.#root = root;
	}

	learn(directory: DirectoryResult): void {
		const executionList = directory.taskResultList.flatMap(
			(taskResult) => taskResult.executionOutcomeList,
		);
		for (const item of executionList) {
			this.#sureByTable.execution.set(item.executionId, item.execution.task_id);
		}
		for (const evidence of directory.evidenceList) {
			this.#sureByTable.evidence.set(evidence.id, evidence.execution_id);
		}
	}

	async refresh(): Promise<void> {
		await Promise.all([
			this.#ownerByNameOf("execution"),
			this.#ownerByNameOf("evidence"),
		]);
	}

	async partOf(taskId: string): Promise<DirectoryPart> {
		const [executionOwnerByName, evidenceOwnerByName] = await Promise.all([
			this.#ownerByNameOf("execution"),
			this.#ownerByNameOf("evidence"),
		]);
		const executionNameList = ownedNameListOf(executionOwnerByName, [taskId]);
		return {
			task: [taskId],
			execution: executionNameList,
			evidence: ownedNameListOf(evidenceOwnerByName, executionNameList),
		};
	}

	async #ownerByNameOf(table: OwnedTable): Promise<Map<string, string>> {
		const nameList = await nameListOf(this.#root, table);
		const ownerList = await mapInParallel(nameList, (name) =>
			this.#ownerOf({ table, name }),
		);
		const ownerByName = new Map(
			nameList.map((name, position) => [
				name,
				ownerList[position] ?? unknownOwner,
			]),
		);
		this.#keepSure(table, nameList);
		return ownerByName;
	}

	#keepSure(table: OwnedTable, nameList: string[]): void {
		const sureByName = this.#sureByTable[table];
		const nameSet = new Set(nameList);
		for (const name of [...sureByName.keys()]) {
			if (!nameSet.has(name)) {
				sureByName.delete(name);
			}
		}
	}

	async #ownerOf(recordName: RecordName): Promise<string> {
		const sureByName = this.#sureByTable[recordName.table];
		const sure = sureByName.get(recordName.name);
		if (sure !== undefined) {
			return sure;
		}
		const read = await readOwner(this.#root, recordName);
		if (read.isSure) {
			sureByName.set(recordName.name, read.owner);
		}
		return read.owner;
	}
}
