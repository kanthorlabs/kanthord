import {
	AgentError,
	ErrorCode,
	ExitCode,
} from "@kanthord/contracts/src/v1/agent.ts";
import type { Agent } from "@kanthord/contracts/src/v1/platform.ts";
import { credentialWarningOf, requireCredentialFile } from "./credential.ts";
import { buildImage, stopAgent } from "./image.ts";
import {
	type RunOption,
	requireNoArgument,
	runOptionOf,
	stopInputOf,
} from "./input.ts";
import { report, UsageError, writeText } from "./output.ts";
import { ContainerPlatform } from "./platform.ts";

type Handler = (argumentList: string[]) => Promise<number>;

interface Pair {
	platform: ContainerPlatform;
	agent: Agent<undefined>;
	stopping: Promise<void> | undefined;
}

const signalList: NodeJS.Signals[] = ["SIGTERM", "SIGINT", "SIGHUP"];

const stopPair = (pair: Pair): Promise<void> => {
	pair.stopping ??= pair.agent.stop().then(() => pair.platform.stop());
	return pair.stopping;
};

const requireNoStop = (pair: Pair): void => {
	if (pair.stopping !== undefined) {
		throw new AgentError(ErrorCode.promptStopped);
	}
};

const checkCredential = async (option: RunOption): Promise<void> => {
	const directory = option.platform.credential;
	const path = option.input.llm.credential?.path;
	if (directory === undefined || path === undefined) {
		return;
	}
	await requireCredentialFile({ directory, path });
	const warning = await credentialWarningOf({ directory, path });
	if (warning !== undefined) {
		await writeText(process.stderr, warning);
	}
};

const runAgent = async (argumentList: string[]): Promise<number> => {
	const option = runOptionOf(argumentList);
	await checkCredential(option);
	const platform = new ContainerPlatform(option.platform);
	const pair: Pair = {
		platform,
		agent: platform.agent({}),
		stopping: undefined,
	};
	process.stdout.on("error", () => undefined);
	for (const signal of signalList) {
		process.on(signal, () => {
			process.stdin.unpipe();
			process.stdin.pause();
			void stopPair(pair);
		});
	}
	try {
		await platform.start();
		await pair.agent.start();
		requireNoStop(pair);
		await pair.agent.run(option.input);
		return ExitCode.settled;
	} finally {
		await stopPair(pair);
	}
};

const handlerByCommand: Record<string, Handler> = {
	image: (argumentList) => {
		requireNoArgument(argumentList);
		return buildImage();
	},
	run: runAgent,
	stop: (argumentList) => stopAgent(stopInputOf(argumentList)),
};

const handlerOf = (command: string): Handler => {
	const handler = Object.hasOwn(handlerByCommand, command)
		? handlerByCommand[command]
		: undefined;
	if (handler === undefined) {
		throw new UsageError("usage");
	}
	return handler;
};

const main = async (): Promise<number> => {
	const [command = "", ...argumentList] = process.argv.slice(2);
	try {
		return await handlerOf(command)(argumentList);
	} catch (error) {
		return report(error);
	}
};

process.exit(await main());
