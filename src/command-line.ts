import { Command, CommanderError, Option } from "commander";
import { z } from "zod";
import {
	type CommandEntry,
	commandList,
	configOption,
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
	valueListByFlag: Record<string, string[]>;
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
	configOption,
	{ flag: "--help", value: "", description: "Print this usage" },
	{ flag: "--version", value: "", description: "Print the version" },
	{
		flag: "--json",
		value: "",
		description: "Print a result or an error as JSON",
	},
];

const commandOptionList = commandList.flatMap((entry) => entry.optionList);

const parsedOptionList = [
	...new Map(
		[...optionList, ...commandOptionList].map((option) => [
			option.flag,
			option,
		]),
	).values(),
];

const repeatableSet = new Set(
	commandOptionList
		.filter(({ isRepeatable }) => isRepeatable)
		.map(({ flag }) => flag),
);

const exitCodeRowList = [
	["0", "Done"],
	["1", "Refused or failed"],
	["2", "Wrong usage"],
];

const errorRowList = [
	["<code>: <message>", "An error is one line on stderr"],
	["--json", "One JSON object with code, message and detail, on stderr"],
	["", "A command can print more than one error"],
];

const renderTable = (rowList: string[][]) => {
	const width = Math.max(...rowList.map(([label = ""]) => label.length));
	return rowList.map(
		([label = "", description]) => `  ${label.padEnd(width)}  ${description}`,
	);
};

const renderOption = (option: OptionLine) => {
	const { flag, value, description, isRepeatable } = option;
	const ending = isRepeatable ? "..." : "";
	return [`${flag} ${value}${ending}`.trim(), description];
};

const renderArgument = (entry: CommandEntry) => {
	const { kind, argumentNameList, isLastOptional } = entry;
	const lastIndex = argumentNameList.length - 1;
	return argumentNameList.map((name, index) => {
		if (name === "kind" && kind !== undefined) return kind;
		return isLastOptional && index === lastIndex ? `[<${name}>]` : `<${name}>`;
	});
};

const renderCommand = (entry: CommandEntry) => {
	const { group, action, isLastRepeatable, description } = entry;
	const ending = isLastRepeatable ? "..." : "";
	const argumentText = `${renderArgument(entry).join(" ")}${ending}`;
	const optionRowList = entry.optionList
		.map(renderOption)
		.map(([label, line = ""]) => [`  ${label}`, line]);
	return [
		[`${group} ${action} ${argumentText}`.trim(), description],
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

// allow-regex: a refused word is printed only as a name, which cannot hold a credential with its address
const nameForm = /^[A-Za-z0-9_./-]+$/;

const nameSchema = z.string().regex(nameForm);

const isName = (word: string) => nameSchema.safeParse(word).success;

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
	if (memberList.length === 0) return [group];
	const isKnown =
		action === undefined ||
		memberList.some((command) => command.action === action);
	return isKnown ? undefined : [group, action];
};

const refuseCommand = (wordList: string[]): Failure => {
	const command = wordList.every(isName) ? wordList.join(" ") : "";
	const message =
		command === ""
			? "Unknown command. It is not printed, because it is not a name."
			: `Unknown command ${JSON.stringify(command)}.`;
	return {
		code: "error.cli.command.unknown",
		message,
		detail: { command },
	};
};

const describeOption = (option: string, isCut: boolean) => {
	if (option === "") {
		return "Unknown option. It is not printed, because it is not a name.";
	}
	const isSwitch = parsedOptionList.some(
		({ flag, value }) => flag === option && value === "",
	);
	return isCut && isSwitch
		? `Option ${option} takes no value.`
		: `Unknown option ${JSON.stringify(option)}.`;
};

const refuseOption = (word: string): Failure => {
	const [head = ""] = word.split("=");
	const option = isName(head) ? head : "";
	return {
		code: "error.cli.option.unknown",
		message: describeOption(option, head !== word),
		detail: { option },
	};
};

const refuseExtra = (word: string): Failure => {
	const argument = isName(word) ? word : "";
	const message =
		argument === ""
			? "Unexpected argument. It is not printed, because it is not a name."
			: `Unexpected argument ${JSON.stringify(argument)}.`;
	return {
		code: "error.cli.argument.unexpected",
		message,
		detail: { argument },
	};
};

const findEntry = ([group, action, , kind]: string[]) => {
	const memberList = commandList.filter(
		(command) => command.group === group && command.action === action,
	);
	return memberList.find((command) => command.kind === kind) ?? memberList[0];
};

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
	const wordList = findUnknownCommand(operandList);
	if (wordList !== undefined) return refuseCommand(wordList);
	const unknown =
		unknownList[0] ?? findMisplaced({ operandList, unknownList, givenList });
	if (unknown !== undefined) return refuseOption(unknown);
	const flagList = givenList
		.map(({ flag }) => flag)
		.filter((flag) => !repeatableSet.has(flag));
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

type ValueListByFlag = Record<string, string[]>;

type Value = { valueList: string[]; valueByFlag: ValueByFlag };

const isLeftOut = (
	{ argumentNameList, isLastOptional, optionList }: CommandEntry,
	{ valueList, valueByFlag }: Value,
) =>
	isLastOptional === true &&
	valueList.length === argumentNameList.length - 1 &&
	optionList.some(({ flag }) => Object.hasOwn(valueByFlag, flag));

const findArgumentCount = (
	entry: CommandEntry,
	value: Value,
): Failure | undefined => {
	const { argumentNameList, isLastRepeatable } = entry;
	const { valueList } = value;
	const missing = argumentNameList[valueList.length];
	if (missing !== undefined && !isLeftOut(entry, value)) {
		return {
			code: "error.cli.argument.missing",
			message: `Argument <${missing}> is missing.`,
			detail: { argument: missing },
		};
	}
	const extra = isLastRepeatable
		? undefined
		: valueList[argumentNameList.length];
	return extra === undefined ? undefined : refuseExtra(extra);
};

type GivenValue = {
	valueByFlag: ValueByFlag;
	valueListByFlag: ValueListByFlag;
};

const findArgumentForm = (
	{ argumentNameList, optionList }: CommandEntry,
	{ valueList, valueByFlag }: Value,
): Failure | undefined => {
	const replacedList = optionList
		.filter(({ flag }) => valueByFlag[flag] !== undefined)
		.map(({ replacedSchema }) => replacedSchema);
	const schemaByName = Object.assign({}, schemaByArgument, ...replacedList);
	const repeatedList = valueList
		.slice(argumentNameList.length)
		.flatMap(() => argumentNameList.slice(-1));
	const givenNameList = argumentNameList.slice(0, valueList.length);
	const invalid = [...givenNameList, ...repeatedList].find(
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
	entry: CommandEntry,
	{ valueByFlag, valueListByFlag }: GivenValue,
): Failure | undefined => {
	const checkedList = [configOption, ...entry.optionList];
	const invalid = checkedList.find(({ flag, schema }) => {
		const value = valueListByFlag[flag] ?? valueByFlag[flag];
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

const findMissingOption = (
	{ optionList }: CommandEntry,
	{ valueByFlag }: GivenValue,
): Failure | undefined => {
	const missing = optionList.find(
		({ flag, isRequired }) => isRequired && valueByFlag[flag] === undefined,
	);
	if (missing === undefined) return undefined;
	const { flag: option } = missing;
	return {
		code: "error.cli.option.missing",
		message: `Option ${option} is missing.`,
		detail: { option },
	};
};

const findValueFailure = (
	operandList: string[],
	given: GivenValue,
): Failure | undefined => {
	const entry = findEntry(operandList);
	if (entry === undefined) return undefined;
	const valueList = operandList.slice(2);
	const { valueByFlag } = given;
	return (
		findArgumentCount(entry, { valueList, valueByFlag }) ??
		findArgumentForm(entry, { valueList, valueByFlag }) ??
		findOptionForm(entry, given) ??
		findMissingOption(entry, given)
	);
};

const readValueList = (givenList: Given[]): ValueListByFlag =>
	Object.fromEntries(
		[...repeatableSet].flatMap((repeatable) => {
			const valueList = givenList
				.filter(({ flag }) => flag === repeatable)
				.flatMap(({ value }) => value ?? []);
			return valueList.length === 0 ? [] : [[repeatable, valueList]];
		}),
	);

export const readCommandLine = (): CommandLine => {
	const parser = new Command()
		.helpOption(false)
		.exitOverride()
		.configureOutput({ writeOut: ignore, writeErr: ignore });
	const givenList: Given[] = [];
	for (const { flag, value, description } of parsedOptionList) {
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
		const empty = { argumentList: [], valueByFlag: {}, valueListByFlag: {} };
		return { ...read, ...empty, command: undefined, failure };
	}
	const { operands: operandList = [], unknown: unknownList = [] } = word ?? {};
	const [group, action, ...argumentList] = operandList;
	const command = action === undefined ? undefined : `${group} ${action}`;
	const valueByFlag = Object.fromEntries(
		givenList.map(({ flag, value }) => [flag, value]),
	);
	const valueListByFlag = readValueList(givenList);
	const given = { valueByFlag, valueListByFlag };
	const valueFailure =
		help || version ? undefined : findValueFailure(operandList, given);
	const failure =
		findFailure({ operandList, unknownList, givenList }) ?? valueFailure;
	return { ...read, ...given, command, argumentList, failure };
};
