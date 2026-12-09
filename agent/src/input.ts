import { type ParseArgsOptionsConfig, parseArgs } from "node:util";
import {
	AgentError,
	ContainerError,
	isErrorCode,
	PromptInput,
	RunInput,
	StopInput,
} from "@kanthord/contracts/src/v1/agent.ts";
import type { z } from "zod";
import { UsageError } from "./output.ts";

const commandSeparator = "--";
const containerScope = "error.container.";

const runOption = {
	name: { type: "string" },
	mount: { type: "string", multiple: true },
	network: { type: "string" },
} satisfies ParseArgsOptionsConfig;

const promptOption = {
	model: { type: "string" },
	models: { type: "string" },
	directory: { type: "string" },
	session: { type: "string" },
} satisfies ParseArgsOptionsConfig;

const parseOption = <Option extends ParseArgsOptionsConfig>(
	argumentList: string[],
	option: Option,
) => {
	try {
		return parseArgs({
			args: argumentList,
			options: option,
			strict: true,
			allowPositionals: true,
		});
	} catch (cause) {
		throw new UsageError("usage", { cause });
	}
};

const errorOf = (code: string, option: string): Error => {
	const detail = { option };
	return code.startsWith(containerScope)
		? new ContainerError(code, { detail })
		: new AgentError(code, { detail });
};

const inputOf = <Schema extends z.ZodType>(
	schema: Schema,
	value: unknown,
): z.output<Schema> => {
	const result = schema.safeParse(value);
	if (result.success) {
		return result.data;
	}
	const issue = result.error.issues.find((item) => isErrorCode(item.message));
	if (issue === undefined) {
		throw new UsageError("usage", { cause: result.error });
	}
	throw errorOf(issue.message, String(issue.path[0] ?? ""));
};

export const requireNoArgument = (argumentList: string[]): void => {
	if (argumentList.length > 0) {
		throw new UsageError("usage");
	}
};

export const runInputOf = (argumentList: string[]): RunInput => {
	const separator = argumentList.indexOf(commandSeparator);
	if (separator === -1) {
		throw new UsageError("usage");
	}
	const { values: option, positionals: positionalList } = parseOption(
		argumentList.slice(0, separator),
		runOption,
	);
	requireNoArgument(positionalList);
	return inputOf(RunInput, {
		name: option.name,
		mountList: option.mount ?? [],
		network: option.network,
		command: argumentList.slice(separator + 1),
	});
};

export const stopInputOf = (argumentList: string[]): StopInput => {
	const { positionals: positionalList } = parseOption(argumentList, {});
	if (positionalList.length !== 1) {
		throw new UsageError("usage");
	}
	return inputOf(StopInput, { name: positionalList[0] });
};

export const promptInputOf = (argumentList: string[]): PromptInput => {
	const { values: option, positionals: positionalList } = parseOption(
		argumentList,
		promptOption,
	);
	if (positionalList.length !== 1) {
		throw new UsageError("usage");
	}
	return inputOf(PromptInput, {
		model: option.model,
		modelFile: option.models,
		directory: option.directory,
		session: option.session,
		prompt: positionalList[0],
	});
};
