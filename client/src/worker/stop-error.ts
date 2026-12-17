import type { KanthordError } from "@kanthord/contracts/src/error.ts";
import {
	ClientError,
	ClientErrorCode,
	HEARTBEAT_GRACE_SECOND,
} from "@kanthord/contracts/src/v1/client.ts";
import {
	MissionError,
	MissionErrorCode,
} from "@kanthord/contracts/src/v1/mission.ts";
import { TaskStatus } from "@kanthord/contracts/src/v1/task.ts";
import { z } from "zod";
import { AttemptShape } from "./attempt.ts";

const millisecondPerSecond = 1000;
const graceMs = HEARTBEAT_GRACE_SECOND * millisecondPerSecond;

const HeartbeatShape = z.looseObject({
	status: z.int(),
	visible_at: z.number().optional(),
});

export const lostErrorOf = (value: unknown): MissionError => {
	const attempt = z.parse(AttemptShape, value);
	return new MissionError(MissionErrorCode.executionHeartbeatLost, {
		detail:
			attempt.heartbeatAt === undefined
				? { started_at: attempt.execution.started_at }
				: { heartbeat_at: attempt.heartbeatAt },
	});
};

export const stopErrorOf = (
	attemptValue: unknown,
	heartbeatValue: unknown,
): KanthordError => {
	const attempt = z.parse(AttemptShape, attemptValue);
	const heartbeat = z.parse(HeartbeatShape, heartbeatValue);
	return heartbeat.status === TaskStatus.paused
		? new ClientError(ClientErrorCode.taskPaused)
		: new MissionError(MissionErrorCode.taskNotExecuting, {
				detail: { task: attempt.task.id, status: heartbeat.status },
			});
};

export const deadlineErrorOf = (value: unknown): MissionError | undefined => {
	const heartbeat = z.parse(HeartbeatShape, value);
	return heartbeat.visible_at !== undefined &&
		heartbeat.visible_at - Date.now() < graceMs
		? new MissionError(MissionErrorCode.executionLimitTime, {
				detail: { visible_at: heartbeat.visible_at },
			})
		: undefined;
};
