import { z } from "zod";
import { idOf } from "./id.ts";
import { Label } from "./label.ts";
import type { RecordDefinition } from "./record.ts";
import { WebUrl } from "./url.ts";

export const TaskStatus = {
	pending: 0,
	available: 1,
	executing: 2,
	blocked: 3,
	paused: 4,
	completed: 5,
	discarded: 6,
} as const;
export type TaskStatus = (typeof TaskStatus)[keyof typeof TaskStatus];

const RepositoryBinding = z
	.string()
	.regex(
		/^[^\s#]+#[^\s#]+$/,
		"The binding is a Git address, then #, then a branch, a tag or a commit.",
	);

const ExternalKey = z.string().regex(/^[a-z0-9]+([._-][a-z0-9]+)*$/);

const Command = z
	.string()
	.min(1)
	.regex(/^[^\n]+$/);

export const Task = z.strictObject({
	id: idOf("task"),
	name: z
		.string()
		.min(1)
		.max(200)
		.regex(/^[^\n]+$/),
	status: z.literal(Object.values(TaskStatus)),
	label: Label.optional(),
	bindings: z
		.strictObject({ repository: RepositoryBinding.optional() })
		.optional(),
	externals: z.record(ExternalKey, WebUrl).optional(),
	verification: z
		.array(Command)
		.refine((commandList) => new Set(commandList).size === commandList.length, {
			message: "A command appears twice.",
		}),
	requirement: z.string("The section is empty."),
	criterion: z.string("The section is empty."),
});
export type Task = z.infer<typeof Task>;

export const taskDefinition: RecordDefinition<Task> = {
	entity: "task",
	schema: Task,
	sectionList: ["requirement", "criterion"],
};
