import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, open, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { KanthordError } from "@kanthord/contracts/src/error.ts";
import { imageVariable } from "@kanthord/contracts/src/v1/agent.ts";
import type { Measurement } from "@kanthord/contracts/src/v1/execution.ts";
import { readRecord, writeRecord } from "@kanthord/contracts/src/v1/record.ts";
import { trimSection } from "@kanthord/contracts/src/v1/section.ts";
import { z } from "zod";
import { measurementOf } from "../../client/src/measurement.ts";
import { report } from "./command.ts";
import type { ScenarioTask } from "./contract.ts";
import {
	FormatError,
	FormatErrorCode,
	type Writing,
	WritingResult,
} from "./format-contract.ts";
import { hasSignal } from "./report-read.ts";
import { scenarioTaskDefinition } from "./scenario-file.ts";
import { alignedOf, type CheckSetting, readDraft } from "./writer-check.ts";
import { WRITER_MODEL, writerPromptOf } from "./writer-prompt.ts";

export interface AgentSetting {
	image: string;
	network: string | undefined;
	credential: string | undefined;
	baseUrl: string | undefined;
	variableList: string[];
}

export interface WritingParams {
	id: string;
	name: string;
	statement: string;
	agent: AgentSetting;
	check: CheckSetting;
}

export interface Written {
	writing: Writing;
	text: string | undefined;
	cause: unknown;
}

interface Checked {
	text: string | undefined;
	error: string | undefined;
	cause: unknown;
}

interface AgentEnd {
	status: number | null;
	stderr: string;
}

interface Composed {
	text: string;
	task: ScenarioTask;
}

interface AgentRunParams {
	argumentList: string[];
	event: string;
	image: string;
}

const agentCommand = resolve(
	import.meta.dirname,
	"..",
	"..",
	"agent",
	"src",
	"command.ts",
);
const draftDirectory = "draft";
const sessionDirectory = "session";
const eventFile = "event.jsonl";
const errorPrefix = "error.";
const STDERR_LIMIT_CHARACTER = 64 * 1024;

const refusableCodeSet = new Set<string>([
	FormatErrorCode.writingFailed,
	FormatErrorCode.writingSignalled,
	FormatErrorCode.draftMissing,
	FormatErrorCode.verificationInvalid,
	FormatErrorCode.recordTaskId,
	FormatErrorCode.recordInvalid,
	FormatErrorCode.commandFailed,
	FormatErrorCode.verificationUnaligned,
]);

const runAgent = async (params: AgentRunParams): Promise<AgentEnd> => {
	const event = await open(params.event, "w");
	try {
		return await new Promise((settle) => {
			const child = spawn(
				process.execPath,
				[agentCommand, ...params.argumentList],
				{
					stdio: ["ignore", event.fd, "pipe"],
					env: { ...process.env, [imageVariable]: params.image },
				},
			);
			const end: AgentEnd = { status: null, stderr: "" };
			child.stderr?.setEncoding("utf8");
			child.stderr?.on("data", (chunk: string) => {
				end.stderr = (end.stderr + chunk).slice(-STDERR_LIMIT_CHARACTER);
			});
			child.on("error", (error) => {
				end.stderr += error.message;
			});
			child.on("close", (status) => settle({ ...end, status }));
		});
	} finally {
		await event.close();
	}
};

const argumentListOf = (place: string, params: WritingParams): string[] => [
	"run",
	"--model",
	WRITER_MODEL,
	"--directory",
	join(place, draftDirectory),
	"--session",
	join(place, sessionDirectory),
	"--mem",
	String(params.check.memoryMegabyte),
	"--cpu",
	String(params.check.cpu),
	...(params.agent.network === undefined
		? []
		: ["--network", params.agent.network]),
	...(params.agent.credential === undefined
		? []
		: ["--credential", params.agent.credential]),
	...(params.agent.baseUrl === undefined
		? []
		: ["--base-url", params.agent.baseUrl]),
	...params.agent.variableList.flatMap((name) => ["--env", name]),
	writerPromptOf({ name: params.name, statement: params.statement }),
];

const agentCodeOf = (stderr: string): string =>
	stderr
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => line.startsWith(errorPrefix))
		.map((line) => line.split(" ")[0] ?? "")
		.at(-1) ?? "";

const recordCodeOf = (error: unknown): string | undefined => {
	const list = error instanceof AggregateError ? error.errors : [error];
	return list.find((item) => item instanceof KanthordError)?.code;
};

const recordInvalid = (reason: string): FormatError =>
	new FormatError(FormatErrorCode.recordInvalid, { detail: { reason } });

const readBackOf = (task: ScenarioTask): Composed => {
	try {
		const text = writeRecord(scenarioTaskDefinition, task);
		return { text, task: readRecord(scenarioTaskDefinition, text) };
	} catch (error) {
		const code = recordCodeOf(error);
		throw code === undefined ? error : recordInvalid(code);
	}
};

const composedOf = (task: ScenarioTask): string => {
	const composed = readBackOf(task);
	if (composed.task.requirement !== trimSection(task.requirement)) {
		throw recordInvalid("requirement_changed");
	}
	return composed.text;
};

const frozenTextOf = async (
	place: string,
	params: WritingParams,
): Promise<string> => {
	const event = join(place, eventFile);
	const end = await runAgent({
		argumentList: argumentListOf(place, params),
		event,
		image: params.agent.image,
	});
	if (end.status !== 0) {
		process.stderr.write(end.stderr);
		throw new FormatError(FormatErrorCode.writingFailed, {
			detail: { code: agentCodeOf(end.stderr), exit_code: end.status ?? -1 },
		});
	}
	if (await hasSignal(event)) {
		throw new FormatError(FormatErrorCode.writingSignalled);
	}
	const draft = await readDraft(join(place, draftDirectory));
	const isNamed = [draft.criterion, ...draft.verification].some((text) =>
		text.includes(params.id),
	);
	if (isNamed) {
		throw new FormatError(FormatErrorCode.recordTaskId);
	}
	const task = {
		name: params.name,
		label: { worker: "coder" },
		verification: draft.verification,
		requirement: params.statement,
		criterion: draft.criterion,
	};
	composedOf(task);
	return composedOf({
		...task,
		verification: await alignedOf(params.check, draft.verification),
	});
};

const refusedOf = (error: unknown): Checked => {
	const isRefused =
		error instanceof FormatError && refusableCodeSet.has(error.code);
	if (!isRefused) {
		return {
			text: undefined,
			error: FormatErrorCode.writingUnchecked,
			cause: error,
		};
	}
	report(error);
	return { text: undefined, error: error.code, cause: undefined };
};

export const digestOfText = (text: string): string =>
	`sha256:${createHash("sha256")
		.update(z.parse(z.string(), text))
		.digest("hex")}`;

export const write = async (
	writingPlace: string,
	params: WritingParams,
): Promise<Written> => {
	const input = z.parse(z.custom<WritingParams>(), params);
	const place = z.parse(z.string(), writingPlace);
	await rm(place, { recursive: true, force: true });
	await mkdir(join(place, draftDirectory), { recursive: true });
	await mkdir(join(place, sessionDirectory), { recursive: true });
	const startedAt = Date.now();
	const frozen: Checked = await frozenTextOf(place, input).then(
		(text) => ({ text, error: undefined, cause: undefined }),
		refusedOf,
	);
	const measurement: Measurement | undefined = await measurementOf(
		join(place, eventFile),
	);
	return {
		writing: {
			result:
				frozen.text === undefined
					? WritingResult.refused
					: WritingResult.frozen,
			...(frozen.error === undefined ? {} : { error: frozen.error }),
			started_at: startedAt,
			ended_at: Date.now(),
			...(measurement === undefined ? {} : { measurement }),
		},
		text: frozen.text,
		cause: frozen.cause,
	};
};
