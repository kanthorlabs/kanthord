import { z } from "zod";
import { digit, isEvery, lowerLetter } from "../text.ts";
import { Epoch } from "./execution.ts";
import { githubRepositoryKey, githubRepositoryReasonOf } from "./git-host.ts";
import { idOf } from "./id.ts";
import { Label, LabelKey } from "./label.ts";
import { asLine, type ReasonOf, trimmed } from "./reason.ts";
import type { ColumnFileDefinition, RecordDefinition } from "./record.ts";
import { RepositoryBinding } from "./repository.ts";
import { LastSectionText, SectionText } from "./section.ts";
import { webUrlReasonOf } from "./url.ts";

export const TaskStatus = {
	discarded: -3,
	paused: -2,
	blocked: -1,
	pending: 0,
	available: 1,
	executing: 2,
	completed: 3,
} as const;
export type TaskStatus = (typeof TaskStatus)[keyof typeof TaskStatus];

const separator = "._-";

const isExternalKey = (text: string): boolean =>
	text !== "" &&
	isEvery(text, `${lowerLetter}${digit}${separator}`) &&
	!separator.includes(text.charAt(0)) &&
	!separator.includes(text.charAt(text.length - 1)) &&
	[...text].every(
		(character, position) =>
			!separator.includes(character) ||
			!separator.includes(text.charAt(position + 1)),
	);

const ExternalKey = z.string().refine(isExternalKey, "malformed_key");

const reasonOfExternal = (key: string): ReasonOf =>
	key === githubRepositoryKey ? githubRepositoryReasonOf : webUrlReasonOf;

const External = z.record(ExternalKey, trimmed()).check((context) => {
	for (const [key, value] of Object.entries(context.value)) {
		const reason = reasonOfExternal(key)(value);
		if (reason !== undefined) {
			context.issues.push({
				code: "custom",
				message: reason,
				input: value,
				path: [key],
			});
		}
	}
});

const annotationLengthLimit = 200;

export const Annotation = z.record(
	LabelKey,
	asLine(trimmed().min(1).max(annotationLengthLimit)),
);
export type Annotation = z.infer<typeof Annotation>;

const Command = asLine(trimmed().min(1));

const Name = asLine(trimmed().min(1).max(200));

export const Task = z.strictObject({
	id: idOf("task"),
	name: Name,
	label: Label.optional(),
	annotation: Annotation.optional(),
	bindings: z
		.strictObject({ repository: RepositoryBinding.optional() })
		.optional(),
	externals: External.optional(),
	verification: z
		.array(Command)
		.refine((commandList) => new Set(commandList).size === commandList.length, {
			message: "duplicated_command",
		}),
	requirement: SectionText.nullable(),
	criterion: LastSectionText.nullable(),
});
export type Task = z.infer<typeof Task>;

const readyColumnList = ["requirement", "criterion"] as const;

export const emptyColumnListOf = (task: Task): string[] => {
	z.parse(Task, task);
	return readyColumnList.filter((column) => task[column] === null);
};

export const leaseStatusList: TaskStatus[] = [
	TaskStatus.executing,
	TaskStatus.paused,
];

export const MESSAGE_TEXT_LIMIT_BYTE = 65_536;
export const MESSAGE_WAIT_LIMIT = 100;

const isWithinTextLimit = (text: string): boolean =>
	Buffer.byteLength(text, "utf8") <= MESSAGE_TEXT_LIMIT_BYTE;

export const MessageText = trimmed().min(1).refine(isWithinTextLimit, {
	message: "too_big",
});

export const Message = z.strictObject({
	id: idOf("message"),
	execution_id: idOf("execution"),
	text: MessageText,
	created_at: Epoch,
});
export type Message = z.infer<typeof Message>;

export const TaskRuntime = z
	.strictObject({
		status: z.literal(Object.values(TaskStatus)),
		worker_id: idOf("worker").optional(),
		visible_at: Epoch.optional(),
		message: z.array(Message).max(MESSAGE_WAIT_LIMIT),
	})
	.refine(
		(runtime) =>
			runtime.worker_id === undefined || runtime.visible_at !== undefined,
		{ message: "without_visible_at", path: ["worker_id"] },
	)
	.refine(
		(runtime) =>
			runtime.visible_at === undefined || runtime.worker_id !== undefined,
		{ message: "without_worker_id", path: ["visible_at"] },
	)
	.refine(
		(runtime) =>
			runtime.status !== TaskStatus.executing ||
			runtime.worker_id !== undefined ||
			runtime.visible_at !== undefined,
		{ message: "missing", path: ["worker_id"] },
	)
	.refine(
		(runtime) =>
			leaseStatusList.includes(runtime.status) ||
			(runtime.worker_id === undefined && runtime.visible_at === undefined),
		{ message: "unexpected", path: ["worker_id"] },
	);
export type TaskRuntime = z.infer<typeof TaskRuntime>;

export const taskDefinition: RecordDefinition<Task> = {
	entity: "task",
	schema: Task,
	sectionList: ["requirement", "criterion"],
};

export const taskRuntimeDefinition: ColumnFileDefinition<TaskRuntime> = {
	entity: "task",
	schema: TaskRuntime,
};
