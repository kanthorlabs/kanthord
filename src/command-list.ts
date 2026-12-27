import { repositoryNameSchema } from "./repository/record.ts";

export const schemaByArgument = { repository: repositoryNameSchema };

type ArgumentName = keyof typeof schemaByArgument;

export type CommandOption = {
	flag: string;
	value: string;
	description: string;
};

export type CommandEntry = {
	group: string;
	action: string;
	argumentNameList: ArgumentName[];
	optionList: CommandOption[];
	description: string;
};

export const commandList: CommandEntry[] = [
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
];
