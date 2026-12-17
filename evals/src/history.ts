import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { ScenarioError, ScenarioErrorCode } from "./contract.ts";
import { lastLineOf, runProgram } from "./program.ts";

export interface HistoryParams {
	image: string;
	directory: string;
	base: string;
}

export interface History {
	position: string;
	bundle: string;
}

export const imageWorkDirectory = "/app";
const bundleFile = "position.bundle";
const refusedStatus = 3;
const headPrefix = "head ";

const historyScript = [
	"set -u",
	"export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null GIT_TERMINAL_PROMPT=0 LC_ALL=C",
	"refuse() { printf '%s' \"$1\"; exit 3; }",
	`cd ${imageWorkDirectory} || refuse directory`,
	"g() { git -c safe.directory='*' \"$@\"; }",
	"head=$(g rev-parse --verify --quiet 'HEAD^{commit}') || refuse head",
	"for ref in $(g for-each-ref --format='%(refname)'); do",
	'\tcommit=$(g rev-parse --verify --quiet "$ref^{commit}") || refuse ref',
	'\tg merge-base --is-ancestor "$commit" "$head" || refuse ref',
	"done",
	"g fsck --unreachable --no-reflogs --no-progress 2>/dev/null | grep -q '^unreachable ' && refuse unreachable",
	'logs="$(g rev-parse --git-dir)/logs"',
	'[ -d "$logs" ] && find "$logs" -type f -size +0c | grep -q . && refuse reflog',
	'[ -n "$(g stash list)" ] && refuse stash',
	'[ -n "$(g status --porcelain)" ] && refuse change',
	"g bundle create --quiet /out/position.bundle HEAD --tags || exit 1",
	"printf 'head %s' \"$head\"",
].join("\n");

export const readHistory = async (params: HistoryParams): Promise<History> => {
	const input = z.parse(
		z.object({ image: z.string(), directory: z.string(), base: z.string() }),
		params,
	);
	await mkdir(input.directory, { recursive: true });
	const ran = await runProgram("podman", [
		"run",
		"--rm",
		"--pull=never",
		"--network",
		"none",
		"--entrypoint",
		"sh",
		"--mount",
		`type=bind,source=${input.directory},target=/out`,
		input.image,
		"-c",
		historyScript,
	]);
	if (ran.status === refusedStatus) {
		throw new ScenarioError(ScenarioErrorCode.imageRepository, {
			detail: { reason: ran.stdout },
		});
	}
	if (ran.status !== 0 || !ran.stdout.startsWith(headPrefix)) {
		throw new Error(
			`the history of the image failed: ${lastLineOf(ran.stderr)}`,
		);
	}
	const position = ran.stdout.slice(headPrefix.length);
	if (!position.startsWith(input.base)) {
		throw new ScenarioError(ScenarioErrorCode.positionMismatch, {
			detail: { base: input.base, head: position },
		});
	}
	return { position, bundle: join(input.directory, bundleFile) };
};
