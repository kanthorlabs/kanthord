import { z } from "zod";
import { digit, isEvery, lowerLetter } from "../text.ts";
import { idOf } from "./id.ts";
import { Label } from "./label.ts";
import { asLine, trimmed } from "./reason.ts";
import type { ColumnFileDefinition, RecordDefinition } from "./record.ts";
import { RepositoryBinding } from "./repository.ts";
import { SectionText } from "./section.ts";
import { WebUrl } from "./url.ts";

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

const Command = asLine(trimmed().min(1));

const Name = asLine(trimmed().min(1).max(200));

export const Task = z.strictObject({
	id: idOf("task"),
	name: Name,
	label: Label.optional(),
	bindings: z
		.strictObject({ repository: RepositoryBinding.optional() })
		.optional(),
	externals: z.record(ExternalKey, WebUrl).optional(),
	verification: z
		.array(Command)
		.refine((commandList) => new Set(commandList).size === commandList.length, {
			message: "duplicated_command",
		}),
	requirement: SectionText.nullable(),
	criterion: SectionText.nullable(),
});
export type Task = z.infer<typeof Task>;

const readyColumnList = ["requirement", "criterion"] as const;

export const emptyColumnListOf = (task: Task): string[] =>
	readyColumnList.filter((column) => task[column] === null);

export const TaskRuntime = z.strictObject({
	status: z.literal(Object.values(TaskStatus)),
});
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
