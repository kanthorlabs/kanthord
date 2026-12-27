import { Command, CommanderError, Option } from "commander";
import {
	type CommandEntry,
	commandList,
	type OptionLine,
	schemaByArgument,
} from "./command-list.ts";
import type { Failure } from "./error.ts";

type CommandLine = {
	help: boolean;
	version: boolean;
	json: boolean;
	config: string | undefined;
	command: string | undefined;
	argumentList: string[];
	valueByFlag: Record<string, string | undefined>;
	usage: string;
	failure: Failure | undefined;
};

type Given = { flag: string; value: string | undefined };

type Word = {
	operandList: string[];
	unknownList: string[];
	givenList: Given[];
};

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

const commandOptionList = commandList.flatMap((entry) => entry.optionList);

const exitCodeRowList = [
	["0", "Done"],
	["1", "Refused or failed"],
	["2", "Wrong usage"],
];

const errorRowList = [
	["<code>: <message>", "One line on stderr"],
	["--json", "One JSON object with code, message and detail, on stderr"],
];

const renderTable = (rowList: string[][]) => {
	const width = Math.max(...rowList.map(([label = ""]) => label.length));
	return rowList.map(
		([label = "", description]) => `  ${label.padEnd(width)}  ${description}`,
	);
};

const renderOption = ({ flag, value, description }: OptionLine) => [
	`${flag} ${value}`.trim(),
	description,
];

const renderCommand = (entry: CommandEntry) => {
	const { group, action, argumentNameList, description } = entry;
	const argumentList = argumentNameList.map((name) => `<${name}>`);
	const optionRowList = entry.optionList
		.map(renderOption)
		.map(([label, line = ""]) => [`  ${label}`, line]);
	return [
		[[group, action, ...argumentList].join(" "), description],
		...optionRowList,
	];
};

const usage = [
	"Usage: kanthord [command] [argument] [option]",
	"",
	"Commands:",
	...renderTable(commandList.flatMap(renderCommand)),
	"",
	"Options:",
	...renderTable(optionList.map(renderOption)),
	"",
	"Exit codes:",
	...renderTable(exitCodeRowList),
	"",
	"Errors:",
	...renderTable(errorRowList),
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

const findEntry = ([group, action]: string[]) =>
	commandList.find(
		(command) => command.group === group && command.action === action,
	);

const findMisplaced = ({ operandList, givenList }: Word) => {
	const ownList = findEntry(operandList)?.optionList ?? [];
	const ownSet = new Set(ownList.map(({ flag }) => flag));
	const foreignSet = new Set(
		commandOptionList
			.map(({ flag }) => flag)
			.filter((flag) => !ownSet.has(flag)),
	);
	return givenList.find(({ flag }) => foreignSet.has(flag))?.flag;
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
	const unknown =
		unknownList[0] ?? findMisplaced({ operandList, unknownList, givenList });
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

type ValueByFlag = Record<string, string | undefined>;

const findArgumentCount = (
	{ argumentNameList }: CommandEntry,
	valueList: string[],
): Failure | undefined => {
	const missing = argumentNameList[valueList.length];
	if (missing !== undefined) {
		return {
			code: "error.cli.argument.missing",
			message: `Argument <${missing}> is missing.`,
			detail: { argument: missing },
		};
	}
	const extra = valueList[argumentNameList.length];
	if (extra !== undefined) {
		return {
			code: "error.cli.argument.unexpected",
			message: `Unexpected argument ${JSON.stringify(extra)}.`,
			detail: { argument: extra },
		};
	}
	return undefined;
};

type Value = { valueList: string[]; valueByFlag: ValueByFlag };

const findArgumentForm = (
	{ argumentNameList, optionList }: CommandEntry,
	{ valueList, valueByFlag }: Value,
): Failure | undefined => {
	const replacedList = optionList
		.filter(({ flag }) => valueByFlag[flag] !== undefined)
		.map(({ replacedSchema }) => replacedSchema);
	const schemaByName = Object.assign({}, schemaByArgument, ...replacedList);
	const invalid = argumentNameList.find(
		(name, index) => !schemaByName[name].safeParse(valueList[index]).success,
	);
	if (invalid === undefined) return undefined;
	return {
		code: "error.cli.argument.invalid",
		message: `Argument <${invalid}> has a wrong form.`,
		detail: { argument: invalid },
	};
};

const findOptionForm = (
	{ optionList }: CommandEntry,
	valueByFlag: ValueByFlag,
): Failure | undefined => {
	const invalid = optionList.find(({ flag, schema }) => {
		const value = valueByFlag[flag];
		return value !== undefined && !schema.safeParse(value).success;
	});
	if (invalid === undefined) return undefined;
	const { flag: option } = invalid;
	return {
		code: "error.cli.option.invalid",
		message: `Option ${option} has a wrong form.`,
		detail: { option },
	};
};

const findValueFailure = (
	operandList: string[],
	valueByFlag: ValueByFlag,
): Failure | undefined => {
	const entry = findEntry(operandList);
	if (entry === undefined) return undefined;
	const valueList = operandList.slice(2);
	return (
		findArgumentCount(entry, valueList) ??
		findArgumentForm(entry, { valueList, valueByFlag }) ??
		findOptionForm(entry, valueByFlag)
	);
};

export const readCommandLine = (): CommandLine => {
	const parser = new Command()
		.helpOption(false)
		.exitOverride()
		.configureOutput({ writeOut: ignore, writeErr: ignore });
	const givenList: Given[] = [];
	for (const { flag, value, description } of [
		...optionList,
		...commandOptionList,
	]) {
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
		const empty = { argumentList: [], valueByFlag: {} };
		return { ...read, ...empty, command: undefined, failure };
	}
	const { operands: operandList = [], unknown: unknownList = [] } = word ?? {};
	const [group, action, ...argumentList] = operandList;
	const command = action === undefined ? undefined : `${group} ${action}`;
	const valueByFlag = Object.fromEntries(
		givenList.map(({ flag, value }) => [flag, value]),
	);
	const valueFailure =
		help || version ? undefined : findValueFailure(operandList, valueByFlag);
	const failure =
		findFailure({ operandList, unknownList, givenList }) ?? valueFailure;
	return { ...read, command, argumentList, valueByFlag, failure };
};
