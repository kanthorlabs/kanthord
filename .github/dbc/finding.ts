import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { KanthordError } from "../../contracts/src/error.ts";

export class WeeklyError extends KanthordError {}

type Status = "open" | "fixed" | "accepted";

interface Finding {
	title: string;
	status: Status;
	digest: string;
}

type FindingByFile = Record<string, Finding>;

export const stateDirectory = ".dev";
export const findingDirectory = join(stateDirectory, "findings");
export const weeklyDirectory = join(stateDirectory, "weekly");
export const beforeFile = join(weeklyDirectory, "before.json");
export const artifact = "dbc-state";
export const statusPrefix = "- Status:";
const titlePrefix = "# ";

const Key = z.string().min(1);

export const Repository = z.string().min(1);

export const gh = (argumentList: string[]): string => {
	try {
		return execFileSync("gh", argumentList, {
			encoding: "utf8",
			stdio: ["ignore", "pipe", "pipe"],
		});
	} catch (cause) {
		throw new WeeklyError("error.weekly.github.refused", {
			cause,
			detail: { command: argumentList.slice(0, 2).join(" ") },
		});
	}
};

export const isAccepted = (argumentList: string[]): boolean => {
	try {
		gh(argumentList);
		return true;
	} catch {
		return false;
	}
};

export const keyOf = (): string => {
	const key = Key.safeParse(process.env.ANTHROPIC_API_KEY);
	if (!key.success) {
		throw new WeeklyError("error.weekly.key.missing", {
			detail: { secret: "ANTHROPIC_API_KEY" },
		});
	}
	return key.data;
};

const findingListOf = (): string[] =>
	existsSync(findingDirectory)
		? readdirSync(findingDirectory)
				.filter((name) => name.startsWith("F") && name.endsWith(".md"))
				.sort()
		: [];

const textOf = (name: string): string =>
	readFileSync(join(findingDirectory, name), "utf8");

export const lineListOf = (name: string): string[] => textOf(name).split("\n");

const settledStatusList: Status[] = ["fixed", "accepted"];

const statusOf = (name: string): Status => {
	const line =
		lineListOf(name).find((item) => item.startsWith(statusPrefix)) ?? "";
	const text = line.slice(statusPrefix.length).trim();
	return settledStatusList.find((status) => text.startsWith(status)) ?? "open";
};

export const titleOf = (name: string): string => {
	const line = lineListOf(name)[0] ?? "";
	return line.startsWith(titlePrefix) ? line.slice(titlePrefix.length) : name;
};

export const findingByFileOf = (): FindingByFile =>
	Object.fromEntries(
		findingListOf().map((name) => [
			name,
			{
				title: titleOf(name),
				status: statusOf(name),
				digest: createHash("sha256").update(textOf(name)).digest("hex"),
			},
		]),
	);

export const environmentOf = <Shape extends z.ZodRawShape>(
	schema: z.ZodObject<Shape>,
): z.infer<z.ZodObject<Shape>> => {
	const parsed = schema.safeParse(process.env);
	if (!parsed.success) {
		throw new WeeklyError("error.weekly.environment.missing", {
			detail: {
				name: parsed.error.issues.map((issue) => issue.path.join(".")),
			},
		});
	}
	return parsed.data;
};
