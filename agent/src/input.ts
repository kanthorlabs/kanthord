import { type ParseArgsOptionsConfig, parseArgs } from "node:util";
import { TextList } from "@kanthord/contracts/src/text.ts";
import {
	ContainerPlatformParams,
	ModelReference,
	MountList,
	MountText,
	OptionText,
	StopInput,
} from "@kanthord/contracts/src/v1/agent.ts";
import { RunInput } from "@kanthord/contracts/src/v1/platform.ts";
import { WebUrl } from "@kanthord/contracts/src/v1/url.ts";
import { z } from "zod";
import { checkedOf, isUsageError } from "./error.ts";
import { UsageError } from "./output.ts";

export interface RunOption {
	platform: ContainerPlatformParams;
	input: RunInput;
}

const sessionOption = {
	model: { type: "string" },
	"base-url": { type: "string" },
	directory: { type: "string" },
	session: { type: "string" },
	message: { type: "boolean" },
} satisfies ParseArgsOptionsConfig;

const runOption = {
	name: { type: "string" },
	mount: { type: "string", multiple: true },
	env: { type: "string", multiple: true },
	network: { type: "string" },
	...sessionOption,
} satisfies ParseArgsOptionsConfig;

const PlatformOption = ContainerPlatformParams.extend({
	mounts: z.array(MountText).pipe(MountList),
});

export const SessionInput = z.strictObject({
	model: ModelReference,
	baseUrl: WebUrl.optional(),
	directory: OptionText,
	session: OptionText,
	message: z.boolean().default(false),
	prompt: OptionText,
});

export type SessionInput = z.infer<typeof SessionInput>;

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

const inputOf = <Schema extends z.ZodType>(
	schema: Schema,
	value: unknown,
): z.output<Schema> => {
	try {
		return checkedOf(schema, value);
	} catch (cause) {
		throw isUsageError(cause) ? new UsageError("usage", { cause }) : cause;
	}
};

const requireOnePositional = (positionalList: string[]): void => {
	if (positionalList.length !== 1) {
		throw new UsageError("usage");
	}
};

export const requireNoArgument = (argumentList: string[]): void => {
	if (z.parse(TextList, argumentList).length > 0) {
		throw new UsageError("usage");
	}
};

export const runOptionOf = (argumentList: string[]): RunOption => {
	const { values: option, positionals: positionalList } = parseOption(
		z.parse(TextList, argumentList),
		runOption,
	);
	requireOnePositional(positionalList);
	const platform = inputOf(PlatformOption, {
		name: option.name,
		directory: option.directory,
		session: option.session,
		mounts: option.mount ?? [],
		network: option.network,
	});
	const input = inputOf(RunInput, {
		prompt: positionalList[0],
		llm: {
			model: option.model,
			variables: option.env ?? [],
			base_url: option["base-url"],
		},
		message: option.message ? process.stdin : undefined,
		event: process.stdout,
	});
	return { platform, input };
};

export const stopInputOf = (argumentList: string[]): StopInput => {
	const { positionals: positionalList } = parseOption(
		z.parse(TextList, argumentList),
		{},
	);
	requireOnePositional(positionalList);
	return inputOf(StopInput, { name: positionalList[0] });
};

export const sessionInputOf = (argumentList: string[]): SessionInput => {
	const { values: option, positionals: positionalList } = parseOption(
		z.parse(TextList, argumentList),
		sessionOption,
	);
	requireOnePositional(positionalList);
	return inputOf(SessionInput, {
		model: option.model,
		baseUrl: option["base-url"],
		directory: option.directory,
		session: option.session,
		message: option.message,
		prompt: positionalList[0],
	});
};
