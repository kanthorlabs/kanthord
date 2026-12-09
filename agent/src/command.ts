import { buildImage, runAgent, stopAgent } from "./container.ts";
import {
	promptInputOf,
	requireNoArgument,
	runInputOf,
	stopInputOf,
} from "./input.ts";
import { report, UsageError } from "./output.ts";
import { runPrompt } from "./prompt.ts";

type Handler = (argumentList: string[]) => Promise<number>;

const handlerByCommand: Record<string, Handler> = {
	image: (argumentList) => {
		requireNoArgument(argumentList);
		return buildImage();
	},
	run: (argumentList) => runAgent(runInputOf(argumentList)),
	stop: (argumentList) => stopAgent(stopInputOf(argumentList)),
	prompt: (argumentList) => runPrompt(promptInputOf(argumentList)),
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
