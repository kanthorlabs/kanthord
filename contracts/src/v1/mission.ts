import { z } from "zod";
import { KanthordError } from "../error.ts";
import { withMethod } from "../method.ts";
import { Verification } from "./evidence.ts";
import { type Execution, Measurement, Revision } from "./execution.ts";
import { idOf } from "./id.ts";
import type { Selector } from "./label.ts";
import type { Outcome } from "./outcome.ts";
import { Pathname } from "./output.ts";
import { AbsolutePath } from "./path.ts";
import { ModelText, PlatformKind } from "./platform.ts";
import { asLine, trimmed } from "./reason.ts";
import type { Message, Task, TaskRuntime, TaskStatus } from "./task.ts";
import { WebUrl } from "./url.ts";

export class MissionError extends KanthordError {}

export const MissionErrorCode = {
	inputInvalid: "error.mission.input.invalid",
	executionUnknown: "error.mission.execution.unknown",
	executionRunning: "error.mission.execution.running",
	taskNotExecuting: "error.mission.task.not_executing",
	taskNotHeld: "error.mission.task.not_held",
	taskUnknown: "error.mission.task.unknown",
	executionMissing: "error.mission.execution.missing",
	messageTooLarge: "error.mission.message.too_large",
	messageTooMany: "error.mission.message.too_many",
	messageWaiting: "error.mission.message.waiting",
	executionLimitTime: "error.execution.limit.time",
	executionLimitCost: "error.execution.limit.cost",
	executionHeartbeatLost: "error.execution.heartbeat.lost",
} as const;
export type MissionErrorCode =
	(typeof MissionErrorCode)[keyof typeof MissionErrorCode];

export const OpenInput = z.strictObject({
	taskId: idOf("task"),
	platform: z.enum(PlatformKind),
	model: ModelText,
	revision: Revision,
});
export type OpenInput = z.infer<typeof OpenInput>;

export const EvidenceFile = z.strictObject({
	source: AbsolutePath,
	pathname: Pathname,
});
export type EvidenceFile = z.infer<typeof EvidenceFile>;

export const EvidenceInput = z
	.strictObject({
		executionId: idOf("execution"),
		name: asLine(trimmed().min(1)),
		verification: Verification.optional(),
		file: EvidenceFile.optional(),
		link: WebUrl.optional(),
	})
	.refine(
		(input) =>
			input.verification !== undefined ||
			input.file !== undefined ||
			input.link !== undefined,
		{ message: "missing_without_link", path: ["file"] },
	)
	.refine((input) => input.file === undefined || input.link === undefined, {
		message: "file_with_link",
		path: ["link"],
	});
export type EvidenceInput = z.infer<typeof EvidenceInput>;

export const CloseInput = z.strictObject({
	executionId: idOf("execution"),
	error: z.instanceof(KanthordError).optional(),
	measurement: Measurement.optional(),
});
export type CloseInput = z.infer<typeof CloseInput>;

export const ReleaseInput = z.strictObject({
	taskId: idOf("task"),
});
export type ReleaseInput = z.infer<typeof ReleaseInput>;

export const HeartbeatInput = z.strictObject({
	executionId: idOf("execution"),
});
export type HeartbeatInput = z.infer<typeof HeartbeatInput>;

export interface Heartbeat {
	execution: Execution;
	status: TaskStatus;
	message: Message[];
	visible_at: number | undefined;
}

export interface MissionExecution {
	open(input: OpenInput): Promise<Execution>;
	close(input: CloseInput): Promise<Execution>;
	heartbeat(input: HeartbeatInput): Promise<Heartbeat>;
}

export const MissionExecution = withMethod<MissionExecution>([
	"open",
	"close",
	"heartbeat",
]);

export interface MissionEvidence {
	add(input: EvidenceInput): Promise<void>;
}

export interface Mission {
	acquire(selector: Selector): Promise<Task | undefined>;
	readonly execution: MissionExecution;
	readonly evidence: MissionEvidence;
	release(input: ReleaseInput): Promise<Outcome>;
}

export const Mission = withMethod<Mission>(["acquire", "release"]);

export const PauseInput = z.strictObject({
	taskId: idOf("task"),
});
export type PauseInput = z.infer<typeof PauseInput>;

export const MessageInput = z.strictObject({
	taskId: idOf("task"),
	text: trimmed().min(1),
});
export type MessageInput = z.infer<typeof MessageInput>;

export interface GiverMessage {
	add(input: MessageInput): Promise<Message>;
}

export interface Giver {
	pause(input: PauseInput): Promise<TaskRuntime>;
	readonly message: GiverMessage;
}
