import { resolve } from "node:path";
import { KanthordError } from "@kanthord/contracts/src/error.ts";
import { toLine } from "@kanthord/contracts/src/text.ts";

export const ExitCode = {
	done: 0,
	error: 1,
	usage: 2,
} as const;

export const defaultDirectory = resolve(
	import.meta.dirname,
	"..",
	"..",
	".dev",
	"evals",
);

const kanthordErrorListOf = (error: unknown): KanthordError[] => {
	if (error instanceof KanthordError) {
		return [error];
	}
	if (error instanceof AggregateError) {
		return error.errors.flatMap(kanthordErrorListOf);
	}
	return [];
};

const lineOf = (error: KanthordError): string =>
	Object.keys(error.detail).length === 0
		? error.code
		: `${error.code} ${toLine(JSON.stringify(error.detail))}`;

export const report = (error: unknown): number => {
	const errorList = kanthordErrorListOf(error);
	const message =
		error instanceof Error ? error.message : String(error ?? "unknown");
	const lineList = errorList.length === 0 ? [message] : errorList.map(lineOf);
	process.stderr.write(`${lineList.join("\n")}\n`);
	return ExitCode.error;
};

export const refuseUsage = (usage: string): number => {
	process.stderr.write(`${usage}\n`);
	return ExitCode.usage;
};
