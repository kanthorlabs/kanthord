import { z } from "zod";
import { executionIdSchema, noteSchema } from "./execution/record.ts";
import { keySchema } from "./key.ts";
import {
	bindingKindList,
	commandSchema,
	modelSchema,
	regressionListSchema,
} from "./project/binding.ts";
import { projectArgumentSchema } from "./project/record.ts";
import { addressSchema, namedAddressSchema } from "./repository/address.ts";
import { branchNameSchema } from "./repository/branch.ts";
import { repositoryNameSchema } from "./repository/record.ts";
import {
	branchTemplateSchema,
	titleTemplateSchema,
} from "./repository/template.ts";
import { stateSchema, taskArgumentSchema } from "./task/record.ts";
import { timeSchema } from "./task/time.ts";

const pathSchema = z
	.string()
	.min(1)
	.refine((text) => !text.includes("://"));

export const schemaByArgument = {
	address: namedAddressSchema,
	repository: repositoryNameSchema,
	file: pathSchema,
	project: projectArgumentSchema,
	kind: z.enum(bindingKindList),
	binding: keySchema,
	model: modelSchema,
	task: taskArgumentSchema,
	execution: executionIdSchema,
};

type ArgumentName = keyof typeof schemaByArgument;

export type OptionLine = {
	flag: string;
	value: string;
	description: string;
	isRepeatable?: boolean;
};

type SchemaByName = Partial<Record<ArgumentName, z.ZodType>>;

export type CommandOption = {
	flag: string;
	value: string;
	description: string;
	schema: z.ZodType;
	isRepeatable?: boolean;
	isRequired?: boolean;
	replacedSchema?: SchemaByName;
};

export type CommandEntry = {
	group: string;
	action: string;
	kind?: (typeof bindingKindList)[number];
	argumentNameList: ArgumentName[];
	isLastRepeatable?: boolean;
	isLastOptional?: boolean;
	optionList: CommandOption[];
	description: string;
};

export const configOption: CommandOption = {
	flag: "--config",
	value: "<file>",
	description: "Use this config file",
	schema: pathSchema,
};

const forceOption: CommandOption = {
	flag: "--force",
	value: "",
	description: "Do the same to the tasks that depend on it",
	schema: z.undefined(),
};

export const commandList: CommandEntry[] = [
	{
		group: "repository",
		action: "create",
		argumentNameList: ["address"],
		optionList: [
			{
				flag: "--name",
				value: "<org>/<name>",
				description: "Use this name, not the one of the address",
				schema: repositoryNameSchema,
				replacedSchema: { address: addressSchema },
			},
			{
				flag: "--template-branch",
				value: "<template>",
				description: "Name the branch of a task",
				schema: branchTemplateSchema,
			},
			{
				flag: "--template-title",
				value: "<template>",
				description: "Name the commit and the pull request of a task",
				schema: titleTemplateSchema,
			},
		],
		description: "Add a repository after git verified its address",
	},
	{
		group: "repository",
		action: "list",
		argumentNameList: [],
		optionList: [],
		description: "List the repositories",
	},
	{
		group: "repository",
		action: "get",
		argumentNameList: ["repository"],
		optionList: [],
		description: "Show one repository",
	},
	{
		group: "project",
		action: "create",
		argumentNameList: ["file"],
		optionList: [],
		description: "Add a project from a Markdown file",
	},
	{
		group: "project",
		action: "list",
		argumentNameList: [],
		optionList: [],
		description: "List the projects",
	},
	{
		group: "project",
		action: "get",
		argumentNameList: ["project"],
		optionList: [],
		description: "Show one project",
	},
	{
		group: "project",
		action: "update",
		argumentNameList: ["project", "file"],
		optionList: [],
		description: "Change the title, Objective and Key Results of a project",
	},
	{
		group: "project",
		action: "bind",
		kind: "repository",
		argumentNameList: ["project", "kind", "binding", "repository"],
		optionList: [
			{
				flag: "--ref-base",
				value: "<branch>",
				description: "Start the work of a task from this branch",
				schema: branchNameSchema,
			},
			{
				flag: "--setup",
				value: "<command>",
				description: "Make a fresh worktree ready",
				schema: z.array(commandSchema),
				isRepeatable: true,
			},
			{
				flag: "--regression",
				value: "<key>=<command>",
				description: "Pass before and after the work of a task",
				schema: regressionListSchema,
				isRepeatable: true,
			},
		],
		description: "Bind a repository to a project",
	},
	{
		group: "project",
		action: "bind",
		kind: "llm",
		argumentNameList: ["project", "kind", "binding", "model"],
		optionList: [],
		description: "Bind a model to a project",
	},
	{
		group: "project",
		action: "unbind",
		argumentNameList: ["project", "kind", "binding"],
		optionList: [],
		description: "Remove a binding that no unfinished task uses",
	},
	{
		group: "project",
		action: "start",
		argumentNameList: ["project"],
		optionList: [],
		description: "Start a project and make its ready tasks available",
	},
	{
		group: "project",
		action: "stop",
		argumentNameList: ["project"],
		optionList: [],
		description: "Stop a project and make its available tasks pending",
	},
	{
		group: "task",
		action: "create",
		argumentNameList: ["file"],
		isLastRepeatable: true,
		optionList: [
			{
				flag: "--project",
				value: "<project>",
				description: "Add the tasks to this project",
				schema: projectArgumentSchema,
				isRequired: true,
			},
			{
				flag: "--worker",
				value: "<worker>",
				description: "Give each new task to this worker",
				schema: keySchema,
			},
			{
				flag: "--available-at",
				value: "<time>",
				description: "Let no worker claim a new task before this time",
				schema: timeSchema,
			},
		],
		description: "Add one task from each Markdown file",
	},
	{
		group: "task",
		action: "list",
		argumentNameList: [],
		optionList: [
			{
				flag: "--project",
				value: "<project>",
				description: "List only the tasks of this project",
				schema: projectArgumentSchema,
			},
			{
				flag: "--status",
				value: "<status>",
				description: "List only the tasks with this status",
				schema: stateSchema.shape.status,
			},
		],
		description: "List the tasks",
	},
	{
		group: "task",
		action: "get",
		argumentNameList: ["task"],
		optionList: [],
		description: "Show one task",
	},
	{
		group: "task",
		action: "update",
		argumentNameList: ["task", "file"],
		isLastOptional: true,
		optionList: [
			{
				flag: "--worker",
				value: "<worker>",
				description: "Give the task to this worker",
				schema: keySchema,
			},
			{
				flag: "--available-at",
				value: "<time>",
				description: "Let no worker claim the task before this time",
				schema: timeSchema,
			},
		],
		description: "Change a task from a Markdown file or an option",
	},
	{
		group: "task",
		action: "pause",
		argumentNameList: ["task"],
		optionList: [],
		description: "Hold a task",
	},
	{
		group: "task",
		action: "resume",
		argumentNameList: ["task"],
		optionList: [],
		description: "Give back a task that you hold",
	},
	{
		group: "task",
		action: "block",
		argumentNameList: ["task"],
		optionList: [
			{
				flag: "--note",
				value: "<text>",
				description: "Say why the task cannot continue",
				schema: noteSchema,
				isRequired: true,
			},
		],
		description: "Block a task that cannot continue without you",
	},
	{
		group: "task",
		action: "unblock",
		argumentNameList: ["task"],
		optionList: [
			{
				flag: "--fresh",
				value: "",
				description: "Let a worker start the task again from nothing",
				schema: z.undefined(),
			},
		],
		description: "Give back a task that is blocked",
	},
	{
		group: "task",
		action: "discard",
		argumentNameList: ["task"],
		optionList: [forceOption],
		description: "Give up a task and keep its record",
	},
	{
		group: "task",
		action: "delete",
		argumentNameList: ["task"],
		optionList: [forceOption],
		description: "Remove a task with its executions",
	},
	{
		group: "execution",
		action: "list",
		argumentNameList: [],
		optionList: [
			{
				flag: "--task",
				value: "<task>",
				description: "Name the task of the executions",
				schema: taskArgumentSchema,
				isRequired: true,
			},
		],
		description: "List the executions of a task",
	},
	{
		group: "execution",
		action: "get",
		argumentNameList: ["execution"],
		optionList: [
			{
				flag: "--task",
				value: "<task>",
				description: "Name the task of the execution",
				schema: taskArgumentSchema,
				isRequired: true,
			},
		],
		description: "Show one execution",
	},
];
