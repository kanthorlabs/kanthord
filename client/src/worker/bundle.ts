import { isEvery } from "@kanthord/contracts/src/text.ts";
import {
	type CommandOutput,
	Platform,
} from "@kanthord/contracts/src/v1/platform.ts";
import {
	RepositoryError,
	RepositoryErrorCode,
} from "@kanthord/contracts/src/v1/repository.ts";
import { redactSecret } from "@kanthord/contracts/src/v1/secret.ts";
import { z } from "zod";
import { CleanCommit } from "./state.ts";

const BundleParams = z.object({
	clean: CleanCommit,
	position: z.string(),
});
export type BundleParams = z.infer<typeof BundleParams>;

const bundleHead = "bundle ";
const failedHead = "failed\n";
const bundlePrefix = "/tmp/kanthord-bundle.";
const bundleName = "/bundle";
const bundleCharacter =
	"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const movedReason = "the clean commit moved";
const unknownReason = "the bundle script gave an unknown output";

const bundleScriptOf = (params: BundleParams): string =>
	[
		"set -u",
		"export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null GIT_TERMINAL_PROMPT=0 GIT_NO_REPLACE_OBJECTS=1 LC_ALL=C",
		`check=${params.clean.check}`,
		`commit=${params.clean.commit}`,
		`position=${params.position}`,
		"failed() { printf 'failed\\n%s' \"$1\"; exit 0; }",
		"last() { printf '%s\\n' \"$1\" | grep -m 1 '^fatal: ' || printf '%s\\n' \"$1\" | tail -n 1; }",
		'head=$(git --git-dir="$check" rev-parse --verify --quiet refs/kanthord/head) || failed "the check repository has no head"',
		`[ "$head" = "$commit" ] || failed "${movedReason}"`,
		`place=$(mktemp -d ${bundlePrefix}XXXXXX 2>&1) || failed "$(last "$place")"`,
		`out=$(git --git-dir="$check" bundle create --quiet "$place${bundleName}" refs/kanthord/head "^$position" 2>&1) || failed "$(last "$out")"`,
		`printf 'bundle %s' "$place${bundleName}"`,
	].join("\n");

const bundleFailedOf = (reason: string): RepositoryError =>
	new RepositoryError(RepositoryErrorCode.bundleFailed, {
		detail: { reason: redactSecret(reason) },
	});

const isBundlePath = (path: string): boolean =>
	path.startsWith(bundlePrefix) &&
	path.endsWith(bundleName) &&
	path.length > bundlePrefix.length + bundleName.length &&
	isEvery(path.slice(bundlePrefix.length, -bundleName.length), bundleCharacter);

const bundlePathOf = (output: CommandOutput): string => {
	const text = output.stdout;
	if (output.exitCode === 0 && text.startsWith(failedHead)) {
		throw bundleFailedOf(text.slice(failedHead.length));
	}
	const path = text.slice(bundleHead.length);
	const isBundle =
		output.exitCode === 0 && text.startsWith(bundleHead) && isBundlePath(path);
	if (!isBundle) {
		throw bundleFailedOf(unknownReason);
	}
	return path;
};

export const bundleOf = async (
	platform: Platform,
	params: BundleParams,
): Promise<Buffer> => {
	const host = z.parse(Platform, platform);
	const output = await host.run(bundleScriptOf(z.parse(BundleParams, params)));
	return host.read(bundlePathOf(output));
};
