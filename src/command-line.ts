import { Command, Option } from "commander";
import type { Failure } from "./error.ts";

type CommandLine = {
	help: boolean;
	version: boolean;
	json: boolean;
	usage: string;
	failure: Failure | undefined;
};

type Given = {
	operandList: string[];
	unknownList: string[];
	flagList: string[];
};

const optionList = [
	{ flag: "--help", description: "Print this usage", repeatable: false },
	{ flag: "--version", description: "Print the version", repeatable: false },
	{
		flag: "--json",
		description: "Print an error as one JSON object",
		repeatable: false,
	},
];

const flagWidth = Math.max(...optionList.map(({ flag }) => flag.length));

const usage = [
	"Usage: kanthord [option]",
	"",
	"Options:",
	...optionList.map(
		({ flag, description }) => `  ${flag.padEnd(flagWidth)}  ${description}`,
	),
	"",
].join("\n");

const ignore = () => {};

const findFailure = ({
	operandList,
	unknownList,
	flagList,
}: Given): Failure | undefined => {
	const [command] = operandList;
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
	const repeated = optionList.find(
		({ flag, repeatable }) =>
			!repeatable && flagList.indexOf(flag) !== flagList.lastIndexOf(flag),
	);
	if (repeated !== undefined) {
		return {
			code: "error.cli.option.repeated",
			message: `Option ${repeated.flag} is given more than once.`,
			detail: { option: repeated.flag },
		};
	}
	return undefined;
};

export const readCommandLine = (): CommandLine => {
	const parser = new Command()
		.helpOption(false)
		.exitOverride()
		.configureOutput({ writeOut: ignore, writeErr: ignore });
	const flagList: string[] = [];
	for (const { flag, description } of optionList) {
		const option = new Option(flag, description);
		parser.addOption(option);
		parser.on(`option:${option.name()}`, () => flagList.push(flag));
	}
	const { operands: operandList, unknown: unknownList } = parser.parseOptions(
		process.argv.slice(2),
	);
	const { help = false, version = false, json = false } = parser.opts();
	const failure = findFailure({ operandList, unknownList, flagList });
	return { help, version, json, usage, failure };
};
