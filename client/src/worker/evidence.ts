import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { KanthordError } from "@kanthord/contracts/src/error.ts";
import { withMethod } from "@kanthord/contracts/src/method.ts";
import type { MissionEvidence } from "@kanthord/contracts/src/v1/mission.ts";
import type { CoderOutput } from "@kanthord/contracts/src/v1/output.ts";
import { Message } from "@kanthord/contracts/src/v1/task.ts";
import { z } from "zod";
import { type Attempt, AttemptShape } from "./attempt.ts";
import { outputPathname } from "./prompt.ts";

interface KeptFile {
	name: string;
	message: Message;
}

const outputEvidenceName = "Agent output";
const errorEvidenceName = "Worker error";
const messageEvidenceName = "Message";
const undeliveredEvidenceName = "Undelivered message";
const messageDirectory = "message";
const errorFile = "error.txt";
const outputColumnByHeading: [string, keyof CoderOutput][] = [
	["Summary", "summary"],
	["Decision", "decision"],
	["Remaining", "remaining"],
	["Blocker", "blocker"],
	["Suggestion", "suggestion"],
];

const outputTextOf = (output: CoderOutput): string =>
	[
		"---",
		"version: 1",
		"---",
		"",
		...outputColumnByHeading.flatMap(([heading, column]) => {
			const text = output[column];
			return typeof text === "string"
				? [`## ${heading}`, "", text, ""]
				: [`## ${heading}`, ""];
		}),
	].join("\n");

const ignore = (): undefined => undefined;

const EvidenceShape = withMethod<MissionEvidence>(["add"]);
const MessageList = z.array(Message);

export class AttemptEvidence {
	readonly #evidence: MissionEvidence;

	constructor(evidence: MissionEvidence) {
		this.#evidence = z.parse(EvidenceShape, evidence);
	}

	keepList(attempt: Attempt, messageList: Message[]): void {
		z.parse(AttemptShape, attempt);
		z.parse(MessageList, messageList);
		for (const message of messageList) {
			attempt.keeping = attempt.keeping
				.then(() =>
					this.#addMessage(attempt, { name: messageEvidenceName, message }),
				)
				.catch(ignore);
		}
	}

	async addUndelivered(attempt: Attempt): Promise<void> {
		z.parse(AttemptShape, attempt);
		for (const message of attempt.inbox.stop()) {
			await this.#addMessage(attempt, {
				name: undeliveredEvidenceName,
				message,
			}).catch(ignore);
		}
	}

	async addOutput(attempt: Attempt): Promise<void> {
		z.parse(AttemptShape, attempt);
		if (attempt.output === undefined || attempt.outputRound === attempt.round) {
			return;
		}
		attempt.outputRound = attempt.round;
		const pathname = attempt.pathnameOf(outputPathname);
		const source = join(attempt.place.evidence, pathname);
		await mkdir(dirname(source), { recursive: true });
		await writeFile(source, outputTextOf(attempt.output));
		await this.#evidence.add({
			executionId: attempt.execution.id,
			name: outputEvidenceName,
			file: { source, pathname },
		});
	}

	async addError(attempt: Attempt, error: unknown): Promise<void> {
		z.parse(AttemptShape, attempt);
		z.parse(z.unknown(), error);
		if (
			attempt.isStopped ||
			error === undefined ||
			error instanceof KanthordError
		) {
			return;
		}
		const source = join(attempt.place.evidence, errorFile);
		await writeFile(
			source,
			error instanceof Error ? (error.stack ?? String(error)) : String(error),
		);
		await this.#evidence.add({
			executionId: attempt.execution.id,
			name: errorEvidenceName,
			file: { source, pathname: errorFile },
		});
	}

	async #addMessage(attempt: Attempt, kept: KeptFile): Promise<void> {
		const pathname = `${messageDirectory}/${kept.message.id}.txt`;
		const source = join(attempt.place.evidence, pathname);
		await mkdir(dirname(source), { recursive: true });
		await writeFile(source, kept.message.text);
		await this.#evidence.add({
			executionId: attempt.execution.id,
			name: kept.name,
			file: { source, pathname },
		});
	}
}
