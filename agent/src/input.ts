import { basename, dirname, posix, resolve } from "node:path";
import { type ParseArgsOptionsConfig, parseArgs } from "node:util";
import { TextList } from "@kanthord/contracts/src/text.ts";
import {
	ModelReference,
	MountList,
	MountTarget,
	MountText,
	OptionText,
	StopInput,
} from "@kanthord/contracts/src/v1/agent.ts";
import {
	ContainerPlatformParams,
	DirectoryKind,
} from "@kanthord/contracts/src/v1/container.ts";
import { AbsolutePath } from "@kanthord/contracts/src/v1/path.ts";
import {
	CredentialKind,
	ModelLevel,
	RunInput,
	ThinkingLevel,
} from "@kanthord/contracts/src/v1/platform.ts";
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
	credential: { type: "string" },
} satisfies ParseArgsOptionsConfig;

const sessionEntryOption = {
	...sessionOption,
	"cost-limit-usd": { type: "string" },
} satisfies ParseArgsOptionsConfig;

const runOption = {
	name: { type: "string" },
	mount: { type: "string", multiple: true },
	env: { type: "string", multiple: true },
	network: { type: "string" },
	"memory-limit-megabyte": { type: "string" },
	"cpu-limit": { type: "string" },
	...sessionOption,
} satisfies ParseArgsOptionsConfig;

const PlatformOption = ContainerPlatformParams.extend({
	mounts: z.array(MountText).pipe(MountList),
});

export const SessionInput = z.strictObject({
	model: ModelReference,
	thinking: ThinkingLevel,
	credential: AbsolutePath.optional(),
	baseUrl: WebUrl.optional(),
	directory: OptionText,
	session: OptionText,
	message: z.boolean().default(false),
	costLimitUsd: z.number().positive().optional(),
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

interface CredentialPlace {
	directory: string | undefined;
	path: string | undefined;
}

const credentialPlaceOf = (file: string | undefined): CredentialPlace =>
	file === undefined || file.trim() === ""
		? { directory: file, path: undefined }
		: {
				directory: dirname(resolve(file)),
				path: posix.join(MountTarget.credential, basename(resolve(file))),
			};

const numberOf = (text: string | undefined): number | undefined =>
	text === undefined ? undefined : Number(text);

const modelLevelOf = (text: string | undefined) => {
	const level = ModelLevel.safeParse(text);
	return level.success ? level.data : { model: text, thinking: undefined };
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
	const credential = credentialPlaceOf(option.credential);
	const platform = inputOf(PlatformOption, {
		name: option.name,
		directory:
			option.directory === undefined
				? undefined
				: { kind: DirectoryKind.mount, path: option.directory },
		session: option.session,
		mounts: option.mount ?? [],
		network: option.network,
		memoryLimitMegabyte: numberOf(option["memory-limit-megabyte"]),
		cpuLimit: numberOf(option["cpu-limit"]),
		credential: credential.directory,
	});
	const input = inputOf(RunInput, {
		prompt: positionalList[0],
		llm: {
			...modelLevelOf(option.model),
			variables: option.env ?? [],
			base_url: option["base-url"],
			credential:
				credential.path === undefined
					? undefined
					: { kind: CredentialKind.file, path: credential.path },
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
		sessionEntryOption,
	);
	requireOnePositional(positionalList);
	const costLimit = option["cost-limit-usd"];
	return inputOf(SessionInput, {
		...modelLevelOf(option.model),
		credential: option.credential,
		baseUrl: option["base-url"],
		directory: option.directory,
		session: option.session,
		message: option.message,
		costLimitUsd: costLimit === undefined ? undefined : Number(costLimit),
		prompt: positionalList[0],
	});
};
