import { HEARTBEAT_GRACE_SECOND } from "@kanthord/contracts/src/v1/client.ts";
import { Execution } from "@kanthord/contracts/src/v1/execution.ts";
import {
	MissionError,
	MissionErrorCode,
} from "@kanthord/contracts/src/v1/mission.ts";
import { Message, TaskRuntime } from "@kanthord/contracts/src/v1/task.ts";
import { z } from "zod";

const JudgeParams = z.object({
	execution: Execution,
	runtime: TaskRuntime,
	now: z.number(),
});
export type JudgeParams = z.infer<typeof JudgeParams>;

const millisecondPerSecond = 1000;
const heartbeatGraceMs = HEARTBEAT_GRACE_SECOND * millisecondPerSecond;

export const isOfExecution = (
	message: Message,
	execution: Execution,
): boolean =>
	z.parse(Message, message).execution_id === z.parse(Execution, execution).id;

export const withoutMessageOf = (
	runtime: TaskRuntime,
	execution: Execution,
): TaskRuntime => {
	z.parse(TaskRuntime, runtime);
	z.parse(Execution, execution);
	return {
		...runtime,
		message: runtime.message.filter(
			(message) => !isOfExecution(message, execution),
		),
	};
};

const lostErrorOf = (execution: Execution): MissionError =>
	new MissionError(MissionErrorCode.executionHeartbeatLost, {
		detail:
			execution.heartbeat_at === undefined
				? { started_at: execution.started_at }
				: { heartbeat_at: execution.heartbeat_at },
	});

const limitErrorOf = (runtime: TaskRuntime): MissionError | undefined =>
	runtime.visible_at === undefined
		? undefined
		: new MissionError(MissionErrorCode.executionLimitTime, {
				detail: { visible_at: runtime.visible_at },
			});

const isPastDeadline = (runtime: TaskRuntime, now: number): boolean =>
	runtime.visible_at !== undefined && now >= runtime.visible_at;

export const judgeErrorOf = (params: JudgeParams): MissionError | undefined => {
	z.parse(JudgeParams, params);
	if (isPastDeadline(params.runtime, params.now)) {
		return limitErrorOf(params.runtime);
	}
	const last = params.execution.heartbeat_at ?? params.execution.started_at;
	return params.now - last > heartbeatGraceMs
		? lostErrorOf(params.execution)
		: undefined;
};

export const leftErrorOf = (params: JudgeParams): MissionError => {
	z.parse(JudgeParams, params);
	return (
		(isPastDeadline(params.runtime, params.now)
			? limitErrorOf(params.runtime)
			: undefined) ?? lostErrorOf(params.execution)
	);
};
