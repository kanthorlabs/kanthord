import { Command, CommanderError, Option } from "commander";
import type { Failure } from "./error.ts";

type CommandLine = {
	help: boolean;
	version: boolean;
	json: boolean;
	config: string | undefined;
	command: string | undefined;
	usage: string;
	failure: Failure | undefined;
};

type Given = { flag: string; value: string | undefined };

type Word = {
	operandList: string[];
	unknownList: string[];
	givenList: Given[];
};

const commandList = [
	{ group: "repository", action: "list", description: "List the repositories" },
];

const optionList = [
	{ flag: "--config", value: "<file>", description: "Use this config file" },
	{ flag: "--help", value: "", description: "Print this usage" },
	{ flag: "--version", value: "", description: "Print the version" },
	{
		flag: "--json",
		value: "",
		description: "Print a result or an error as JSON",
	},
];

const renderTable = (rowList: string[][]) => {
	const width = Math.max(...rowList.map(([label = ""]) => label.length));
	return rowList.map(
		([label = "", description]) => `  ${label.padEnd(width)}  ${description}`,
	);
};

const usage = [
	"Usage: kanthord [command] [option]",
	"",
	"Commands:",
	...renderTable(
		commandList.map(({ group, action, description }) => [
			`${group} ${action}`,
			description,
		]),
	),
	"",
	"Options:",
	...renderTable(
		optionList.map(({ flag, value, description }) => [
			`${flag} ${value}`.trim(),
			description,
		]),
	),
	"",
].join("\n");

const ignore = () => {};

const allowMissingValue = (error: unknown) => {
	const isMissing =
		error instanceof CommanderError &&
		error.code === "commander.optionMissingArgument";
	if (!isMissing) throw error;
	return undefined;
};

const parseWord = (parser: Command) => {
	try {
		return parser.parseOptions(process.argv.slice(2));
	} catch (error) {
		return allowMissingValue(error);
	}
};

const refuseMissingValue = (option: string): Failure => ({
	code: "error.cli.option.value_missing",
	message: `Option ${option} has no value.`,
	detail: { option },
});

const findUnknownCommand = ([group, action]: string[]) => {
	if (group === undefined) return undefined;
	const memberList = commandList.filter((command) => command.group === group);
	if (memberList.length === 0) return group;
	const isKnown =
		action === undefined ||
		memberList.some((command) => command.action === action);
	return isKnown ? undefined : `${group} ${action}`;
};

const findFailure = ({
	operandList,
	unknownList,
	givenList,
}: Word): Failure | undefined => {
	const command = findUnknownCommand(operandList);
	if (command !== undefined) {
		return {
			code: "error.cli.command.unknown",
			message: `Unknown command ${JSON.stringify(command)}.`,
			detail: { command },
		};
	}
	const [unknown] = unknownList;
	if (unknown !== undefined) {
		return {
			code: "error.cli.option.unknown",
			message: `Unknown option ${JSON.stringify(unknown)}.`,
			detail: { option: unknown },
		};
	}
	const flagList = givenList.map(({ flag }) => flag);
	const repeated = flagList.find(
		(flag, index) => flagList.indexOf(flag) !== index,
	);
	if (repeated !== undefined) {
		return {
			code: "error.cli.option.repeated",
			message: `Option ${repeated} is given more than once.`,
			detail: { option: repeated },
		};
	}
	return undefined;
};

const findUnexpectedArgument = ([, , argument]: string[]):
	| Failure
	| undefined => {
	if (argument === undefined) return undefined;
	return {
		code: "error.cli.argument.unexpected",
		message: `Unexpected argument ${JSON.stringify(argument)}.`,
		detail: { argument },
	};
};

export const readCommandLine = (): CommandLine => {
	const parser = new Command()
		.helpOption(false)
		.exitOverride()
		.configureOutput({ writeOut: ignore, writeErr: ignore });
	const givenList: Given[] = [];
	for (const { flag, value, description } of optionList) {
		const option = new Option(`${flag} ${value}`.trim(), description);
		parser.addOption(option);
		parser.on(`option:${option.name()}`, (given?: string) =>
			givenList.push({ flag, value: given }),
		);
	}
	const word = parseWord(parser);
	const { help = false, version = false, json = false, config } = parser.opts();
	const read = { help, version, json, config, usage };
	const valueless =
		word === undefined
			? process.argv.at(-1)
			: givenList.find(({ value }) => value === "")?.flag;
	if (valueless !== undefined) {
		const failure = refuseMissingValue(valueless);
		return { ...read, command: undefined, failure };
	}
	const { operands: operandList = [], unknown: unknownList = [] } = word ?? {};
	const [group, action] = operandList;
	const command = action === undefined ? undefined : `${group} ${action}`;
	const extra =
		help || version ? undefined : findUnexpectedArgument(operandList);
	const failure = findFailure({ operandList, unknownList, givenList }) ?? extra;
	return { ...read, command, failure };
};
