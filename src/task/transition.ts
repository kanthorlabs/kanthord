import { z } from "zod";
import { keySchema } from "../key.ts";
import { circumstanceSchema, listWaiting } from "./ready.ts";
import { stateSchema, type TaskState } from "./record.ts";

export const refused = "refused";

const sameStatus = "same";

const requestSchema = z.discriminatedUnion("command", [
	z.strictObject({
		command: z.literal("create"),
		worker_id: keySchema.optional(),
		available_at: z.number().optional(),
	}),
	z.strictObject({
		command: z.literal("start"),
		...circumstanceSchema.omit({ now: true }).shape,
	}),
	z.strictObject({
		command: z.literal("block"),
		execution_id: stateSchema.shape.execution_id.unwrap(),
	}),
	z.strictObject({ command: z.literal("unblock"), isFresh: z.boolean() }),
	z.strictObject({
		command: z.literal("update"),
		worker_id: keySchema.optional(),
		available_at: z.number().optional(),
	}),
	z.strictObject({
		command: z.enum(["stop", "pause", "resume", "discard", "delete"]),
	}),
]);

export type TransitionRequest = z.infer<typeof requestSchema>;

type Next = { state: TaskState | null };

export type Transition = Next | typeof refused;

type Status = TaskState["status"];

type Row = {
	fromList: (Status | null)[];
	to: Status | typeof sameStatus | null;
};

const rowByCommand: Record<TransitionRequest["command"], Row> = {
	create: { fromList: [null], to: "pending" },
	start: { fromList: ["pending"], to: "available" },
	stop: { fromList: ["available"], to: "pending" },
	pause: { fromList: ["pending", "available"], to: "paused" },
	resume: { fromList: ["paused"], to: "pending" },
	block: { fromList: ["pending", "available"], to: "blocked" },
	unblock: { fromList: ["blocked"], to: "pending" },
	discard: {
		fromList: ["pending", "available", "paused", "blocked"],
		to: "discarded",
	},
	update: { fromList: ["pending", "paused", "blocked"], to: sameStatus },
	delete: {
		fromList: ["pending", "available", "paused", "blocked", "discarded"],
		to: null,
	},
};

const isUnready = (state: TaskState | null, request: TransitionRequest) => {
	if (state === null || request.command !== "start") return false;
	const { project_status, dependencyList } = request;
	const circumstance = { project_status, dependencyList, now: Date.now() };
	return listWaiting(state, circumstance).length > 0;
};

const changeProperty = (
	request: TransitionRequest,
	now: number,
): Partial<TaskState> => {
	switch (request.command) {
		case "create":
			return {
				worker_id: request.worker_id ?? null,
				execution_id: null,
				used_time: 0,
				used_retry: 0,
				available_at: request.available_at ?? now,
			};
		case "resume":
			return { available_at: now };
		case "block":
			return { execution_id: request.execution_id };
		case "unblock":
			return {
				used_time: 0,
				used_retry: 0,
				available_at: now,
				...(request.isFresh && { worker_id: null }),
			};
		case "update":
			return {
				...(request.worker_id !== undefined && {
					worker_id: request.worker_id,
				}),
				...(request.available_at !== undefined && {
					available_at: request.available_at,
				}),
			};
		default:
			return {};
	}
};

export const transition = (
	state: TaskState | null,
	request: TransitionRequest,
): Transition => {
	const checkedState = z.parse(stateSchema.nullable(), state);
	const checkedRequest = z.parse(requestSchema, request);
	const { fromList, to } = rowByCommand[checkedRequest.command];
	const from = checkedState?.status ?? null;
	if (!fromList.includes(from)) return refused;
	if (isUnready(checkedState, checkedRequest)) return refused;
	if (to === null) return { state: null };
	const now = Date.now();
	const next = stateSchema.parse({
		...checkedState,
		...changeProperty(checkedRequest, now),
		status: to === sameStatus ? from : to,
		updated_at: now,
	});
	return { state: next };
};
