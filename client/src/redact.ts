import { Text } from "@kanthord/contracts/src/text.ts";
import { redactSecret } from "@kanthord/contracts/src/v1/secret.ts";
import { z } from "zod";

const lineFeed = "\n";

const redactValue = (value: unknown): unknown => {
	if (typeof value === "string") {
		return redactSecret(value);
	}
	if (Array.isArray(value)) {
		return value.map(redactValue);
	}
	if (typeof value !== "object" || value === null) {
		return value;
	}
	return Object.fromEntries(
		Object.entries(value).map(([key, item]) => [
			redactSecret(key),
			redactValue(item),
		]),
	);
};

const parseLine = (line: string): unknown => {
	try {
		return JSON.parse(line);
	} catch {
		return undefined;
	}
};

const redactJsonLine = (line: string): string => {
	const value = parseLine(line);
	return value === undefined || typeof value !== "object" || value === null
		? line
		: JSON.stringify(redactValue(value));
};

export const redactText = (text: string): string =>
	redactSecret(
		z.parse(Text, text).split(lineFeed).map(redactJsonLine).join(lineFeed),
	);

const Detail = z.record(z.string(), z.unknown());

export const redactDetail = (detail: Record<string, unknown>): unknown =>
	redactValue(z.parse(Detail, detail));
