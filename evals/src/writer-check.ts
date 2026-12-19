import { lstat, readFile } from "node:fs/promises";
import { join } from "node:path";
import { toLineFeed } from "@kanthord/contracts/src/text.ts";
import { z } from "zod";
import { FormatError, FormatErrorCode } from "./format-contract.ts";
import { imageWorkDirectory } from "./history.ts";
import { lastLineOf, runProgram } from "./program.ts";
import {
	COMMAND_COUNT_LIMIT,
	COMMAND_LIMIT_SECOND,
	CRITERION_FILE,
	VERIFICATION_FILE,
} from "./writer-prompt.ts";

export interface Draft {
	criterion: string;
	verification: string[];
}

export interface CheckSetting {
	image: string;
	reference: string;
	memoryMegabyte: number;
	cpu: number;
}

interface CommandRun {
	command: string;
	reference: string | undefined;
}

const DRAFT_LIMIT_BYTE = 65_536;
const OUTPUT_LIMIT_CHARACTER = 64 * 1024;
const byteOrderMark = "\uFEFF";
const applyFailedMark = "kanthord-reference-unapplied";
const patchTarget = "/change.patch";
const placeReference = "reference";
const noCommand = "true";
const unstartedStatus = 125;

const draftMissing = (pathname: string, reason: string): FormatError =>
	new FormatError(FormatErrorCode.draftMissing, {
		detail: { pathname, reason },
	});

const sanitizedOf = (text: string): string => {
	const lineFed = toLineFeed(text);
	return (
		lineFed.startsWith(byteOrderMark) ? lineFed.slice(1) : lineFed
	).trim();
};

const decodedOf = (content: Buffer, pathname: string): string => {
	try {
		return new TextDecoder("utf-8", { fatal: true }).decode(content);
	} catch {
		throw draftMissing(pathname, "not_utf8");
	}
};

const readDraftFile = async (
	directory: string,
	pathname: string,
): Promise<string> => {
	const path = join(directory, pathname);
	const found = await lstat(path).catch(() => undefined);
	if (found === undefined) {
		throw draftMissing(pathname, "missing");
	}
	if (!found.isFile()) {
		throw draftMissing(pathname, "not_regular");
	}
	if (found.size >= DRAFT_LIMIT_BYTE) {
		throw draftMissing(pathname, "too_large");
	}
	return sanitizedOf(decodedOf(await readFile(path), pathname));
};

export const readDraft = async (directory: string): Promise<Draft> => {
	const path = z.parse(z.string(), directory);
	const criterion = await readDraftFile(path, CRITERION_FILE);
	if (criterion === "") {
		throw draftMissing(CRITERION_FILE, "empty");
	}
	const verification = (await readDraftFile(path, VERIFICATION_FILE))
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => line !== "");
	const count = verification.length;
	if (count < 1 || count > COMMAND_COUNT_LIMIT) {
		throw new FormatError(FormatErrorCode.verificationInvalid, {
			detail: { count },
		});
	}
	return { criterion, verification };
};

const scriptOf = (reference: string | undefined): string =>
	[
		`cd ${imageWorkDirectory} || exit 1`,
		...(reference === undefined
			? []
			: [
					`git -c safe.directory='*' apply --binary ${patchTarget} || { echo ${applyFailedMark} >&2; exit 1; }`,
				]),
		'exec sh -c "$1"',
	].join("\n");

const statusOf = async (
	setting: CheckSetting,
	run: CommandRun,
): Promise<number> => {
	const memory = `${setting.memoryMegabyte}m`;
	const ran = await runProgram(
		"podman",
		[
			"run",
			"--rm",
			"--pull=never",
			"--network",
			"none",
			"--http-proxy=false",
			"--memory",
			memory,
			"--memory-swap",
			memory,
			"--cpus",
			String(setting.cpu),
			"--timeout",
			String(COMMAND_LIMIT_SECOND),
			...(run.reference === undefined
				? []
				: [
						"--mount",
						`type=bind,source=${run.reference},target=${patchTarget},readonly=true`,
					]),
			"--entrypoint",
			"sh",
			setting.image,
			"-c",
			scriptOf(run.reference),
			"sh",
			run.command,
		],
		{ outputLimit: OUTPUT_LIMIT_CHARACTER },
	);
	const markAt =
		run.reference === undefined ? -1 : ran.stderr.lastIndexOf(applyFailedMark);
	if (markAt !== -1) {
		throw new Error(
			`the reference change does not apply: ${lastLineOf(ran.stderr.slice(0, markAt))}`,
		);
	}
	if (ran.status === unstartedStatus) {
		throw new Error(
			`the container of a command did not start: ${lastLineOf(ran.stderr)}`,
		);
	}
	return ran.status ?? 1;
};

export const requireReference = async (
	setting: CheckSetting,
): Promise<void> => {
	const input = z.parse(z.custom<CheckSetting>(), setting);
	const status = await statusOf(input, {
		command: noCommand,
		reference: input.reference,
	});
	if (status !== 0) {
		throw new Error(
			`the check of the reference change ended with the status ${status}`,
		);
	}
};

export const alignedOf = async (
	setting: CheckSetting,
	verification: string[],
): Promise<string[]> => {
	const input = z.parse(z.custom<CheckSetting>(), setting);
	const keptList: string[] = [];
	let lastStatus = 0;
	for (const command of z.parse(z.array(z.string()), verification)) {
		lastStatus = await statusOf(input, {
			command,
			reference: input.reference,
		});
		if (lastStatus === 0) {
			keptList.push(command);
		}
	}
	if (keptList.length === 0) {
		throw new FormatError(FormatErrorCode.commandFailed, {
			detail: { place: placeReference, exit_code: lastStatus },
		});
	}
	for (const command of keptList) {
		const status = await statusOf(input, { command, reference: undefined });
		if (status !== 0) {
			return keptList;
		}
	}
	throw new FormatError(FormatErrorCode.verificationUnaligned);
};
