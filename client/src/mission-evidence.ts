import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { Text } from "@kanthord/contracts/src/text.ts";
import {
	type Evidence,
	evidenceDefinition,
} from "@kanthord/contracts/src/v1/evidence.ts";
import { Execution } from "@kanthord/contracts/src/v1/execution.ts";
import { newId } from "@kanthord/contracts/src/v1/id.ts";
import {
	type ExecutionPlace,
	evidenceDirectoryOf,
	fileDirectoryOf,
	fileLinkOf,
} from "@kanthord/contracts/src/v1/layout.ts";
import {
	type EvidenceFile,
	EvidenceInput,
	MissionError,
	MissionErrorCode,
	type MissionEvidence,
} from "@kanthord/contracts/src/v1/mission.ts";
import { writeRecord } from "@kanthord/contracts/src/v1/record.ts";
import { type Message, TaskRuntime } from "@kanthord/contracts/src/v1/task.ts";
import { z } from "zod";
import { dataOf, FileRoot, nameListOf, placeOf } from "./mission-root.ts";
import { isOfExecution, withoutMessageOf } from "./mission-rule.ts";
import { redactText } from "./redact.ts";

const evidenceNameLimit = 200;
const undeliveredEvidenceName = "Undelivered message";
const messageDirectory = "message";
const refusedTargetReasonList = ["EEXIST", "ENOTDIR", "EISDIR", "ENAMETOOLONG"];
const refusedSourceReasonList = [
	"ENOENT",
	"ENOTDIR",
	"EISDIR",
	"EACCES",
	"ELOOP",
	"ENAMETOOLONG",
];
const pathnamePath = ["file", "pathname"];
const sourcePath = ["file", "source"];
const pathnameSeparator = "/";

interface SystemError {
	code: string;
}

const isSystemError = (error: unknown): error is SystemError =>
	error instanceof Error && "code" in error && typeof error.code === "string";

const inputInvalidOf = (path: string[], cause?: unknown): MissionError =>
	new MissionError(MissionErrorCode.inputInvalid, {
		cause,
		detail: { path },
	});

const refusedTargetOf = (error: unknown): unknown =>
	isSystemError(error) && refusedTargetReasonList.includes(error.code)
		? inputInvalidOf(pathnamePath, error)
		: error;

const readSource = async (source: string): Promise<string> => {
	try {
		return await readFile(source, "utf8");
	} catch (error) {
		throw isSystemError(error) && refusedSourceReasonList.includes(error.code)
			? inputInvalidOf(sourcePath, error)
			: error;
	}
};

const removeDirectory = async (
	directory: string | undefined,
): Promise<void> => {
	if (directory !== undefined) {
		await rm(directory, { recursive: true, force: true });
	}
};

const makeParent = async (target: string): Promise<string | undefined> => {
	try {
		return await mkdir(dirname(target), { recursive: true });
	} catch (error) {
		throw refusedTargetOf(error);
	}
};

const foldOf = (name: string): string =>
	name
		.normalize("NFC")
		.toLowerCase()
		.toUpperCase()
		.toLowerCase()
		.normalize("NFC");

const refuseFoldedPart = async (
	directory: string,
	pathname: string,
): Promise<void> => {
	let parent = directory;
	for (const part of pathname.split(pathnameSeparator)) {
		const folded = foldOf(part);
		const nameList = await nameListOf(parent);
		if (nameList.some((name) => name !== part && foldOf(name) === folded)) {
			throw inputInvalidOf(pathnamePath);
		}
		parent = join(parent, part);
	}
};

const isHighSurrogate = (text: string): boolean => {
	const code = text.charCodeAt(text.length - 1);
	return code >= 0xd800 && code <= 0xdbff;
};

const nameOf = (name: string): string => {
	const cut = name.trim().slice(0, evidenceNameLimit);
	return isHighSurrogate(cut) ? cut.slice(0, -1) : cut;
};

export const messageFileOf = (messageId: string): string =>
	`${messageDirectory}/${z.parse(Text, messageId)}.txt`;

const Undelivered = z.object({ execution: Execution, runtime: TaskRuntime });
export type Undelivered = z.infer<typeof Undelivered>;

export class FileEvidence implements MissionEvidence {
	readonly #root: FileRoot;

	constructor(root: FileRoot) {
		this.#root = z.parse(z.instanceof(FileRoot), root);
	}

	async add(value: EvidenceInput): Promise<void> {
		const input = dataOf(z.safeParse(EvidenceInput, value));
		const execution = await this.#root.runningOf(input.executionId);
		const lock = await this.#root.lock(execution.task_id);
		await this.#root.held(lock, this.#addLocked(input));
	}

	async #addLocked(input: EvidenceInput): Promise<void> {
		const current = await this.#root.runningOf(input.executionId);
		await this.#root.requireResult(current.task_id);
		const place =
			input.file === undefined
				? undefined
				: `${fileDirectoryOf(placeOf(current))}/${input.file.pathname}`;
		const created =
			input.file === undefined
				? undefined
				: await this.#copy(input.file, placeOf(current));
		try {
			await this.#writeEvidence(current, {
				id: newId("evidence"),
				execution_id: current.id,
				name: nameOf(input.name),
				link: place === undefined ? input.link : fileLinkOf(place),
				verification: input.verification,
				content: null,
			});
		} catch (error) {
			await this.#removeCopy(place);
			await removeDirectory(created);
			throw error;
		}
	}

	async leaveUndelivered(undelivered: Undelivered): Promise<Execution> {
		z.parse(Undelivered, undelivered);
		let execution = undelivered.execution;
		const leftList = undelivered.runtime.message.filter((message) =>
			isOfExecution(message, execution),
		);
		if (leftList.length === 0) {
			return execution;
		}
		for (const message of leftList) {
			execution = await this.#writeMessageEvidence(execution, message);
		}
		await this.#root.writeRuntime(
			execution.task_id,
			withoutMessageOf(undelivered.runtime, execution),
		);
		return execution;
	}

	async #writeMessageEvidence(
		execution: Execution,
		message: Message,
	): Promise<Execution> {
		const pathname = messageFileOf(message.id);
		const place = `${fileDirectoryOf(placeOf(execution))}/${pathname}`;
		const target = join(this.#root.path, place);
		await mkdir(dirname(target), { recursive: true });
		await writeFile(target, redactText(message.text));
		const evidence: Evidence = {
			id: newId("evidence"),
			execution_id: execution.id,
			name: undeliveredEvidenceName,
			link: fileLinkOf(place),
			content: null,
		};
		await this.#writeEvidence(execution, evidence);
		return {
			...execution,
			evidence: [...execution.evidence, evidence.id].sort(),
		};
	}

	async #writeEvidence(
		execution: Execution,
		evidence: Evidence,
	): Promise<void> {
		const directory = evidenceDirectoryOf({
			...placeOf(execution),
			evidenceId: evidence.id,
		});
		await this.#root.writeNew({
			directory,
			text: writeRecord(evidenceDefinition, evidence),
		});
		try {
			await this.#root.writeExecution({
				...execution,
				evidence: [...execution.evidence, evidence.id].sort(),
			});
		} catch (error) {
			await rm(join(this.#root.path, directory), {
				recursive: true,
				force: true,
			});
			throw error;
		}
	}

	async #copy(
		file: EvidenceFile,
		place: ExecutionPlace,
	): Promise<string | undefined> {
		const directory = join(this.#root.path, fileDirectoryOf(place));
		await refuseFoldedPart(directory, file.pathname);
		const text = redactText(await readSource(file.source));
		const target = join(directory, file.pathname);
		const created = await makeParent(target);
		try {
			await writeFile(target, text, { flag: "wx" });
		} catch (error) {
			await removeDirectory(created);
			throw refusedTargetOf(error);
		}
		return created;
	}

	async #removeCopy(place: string | undefined): Promise<void> {
		if (place !== undefined) {
			await rm(join(this.#root.path, place), { force: true });
		}
	}
}
