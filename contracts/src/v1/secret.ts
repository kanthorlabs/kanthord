import { z } from "zod";
import { KanthordError } from "../error.ts";
import { foundListOf } from "./secret-detector.ts";
import { withKeyPlace } from "./secret-key.ts";
import { kindOrder, redactedMarkOf, SecretKind } from "./secret-kind.ts";
import { lineFeed, type Place } from "./secret-sign.ts";
import {
	lastAtOrBefore,
	originStartOf,
	spanAt,
	viewOf,
} from "./secret-view.ts";

export class SecretError extends KanthordError {}

export const ErrorCode = {
	readRefused: "error.secret.read.refused",
	scanFailed: "error.secret.scan.failed",
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

export const ScanFailedDetail = z.strictObject({
	code: z.literal(ErrorCode.scanFailed),
	detail: z.strictObject({ tool: z.string().min(1) }),
});

export type ScanFailedDetail = z.infer<typeof ScanFailedDetail>;

const isOrdered = (place: Place): boolean => place.start < place.end;

export const SecretMatch = z
	.strictObject({
		kind: z.enum(SecretKind),
		line: z.int().positive(),
		start: z.int().nonnegative(),
		end: z.int().positive(),
	})
	.refine(isOrdered, {
		message: "The value of a match starts before it ends.",
		path: ["end"],
	});

export type SecretMatch = z.infer<typeof SecretMatch>;

const lineFeedListOf = (text: string): number[] => {
	const lineFeedList: number[] = [];
	let at = text.indexOf(lineFeed);
	while (at !== -1) {
		lineFeedList.push(at);
		at = text.indexOf(lineFeed, at + 1);
	}
	return lineFeedList;
};

const byOrder = (left: SecretMatch, right: SecretMatch): number =>
	kindOrder.indexOf(left.kind) - kindOrder.indexOf(right.kind) ||
	left.line - right.line ||
	left.start - right.start;

export const secretMatchListOf = (text: string): SecretMatch[] => {
	const input = z.parse(z.string(), text);
	const view = viewOf(input);
	const lineFeedList = lineFeedListOf(input);
	return withKeyPlace(view.text, foundListOf(view.text))
		.map((found) =>
			SecretMatch.parse({
				kind: found.kind,
				line:
					lastAtOrBefore(
						lineFeedList,
						originStartOf(view, found.lineStart) - 1,
					) + 2,
				start: spanAt(view, found.start).start,
				end: spanAt(view, found.end - 1).end,
			}),
		)
		.sort(byOrder);
};

const byStart = (left: SecretMatch, right: SecretMatch): number =>
	left.start - right.start ||
	kindOrder.indexOf(left.kind) - kindOrder.indexOf(right.kind);

const mergedOf = (matchList: SecretMatch[]): SecretMatch[] => {
	const mergedList: SecretMatch[] = [];
	for (const match of matchList.toSorted(byStart)) {
		const last = mergedList.at(-1);
		if (last !== undefined && match.start < last.end) {
			last.end = Math.max(last.end, match.end);
			last.kind =
				kindOrder.indexOf(match.kind) < kindOrder.indexOf(last.kind)
					? match.kind
					: last.kind;
			continue;
		}
		mergedList.push({ ...match });
	}
	return mergedList;
};

export const redactSecret = (text: string): string => {
	const input = z.parse(z.string(), text);
	const partList: string[] = [];
	let at = 0;
	for (const match of mergedOf(secretMatchListOf(input))) {
		partList.push(input.slice(at, match.start), redactedMarkOf(match.kind));
		at = match.end;
	}
	partList.push(input.slice(at));
	return partList.join("");
};
