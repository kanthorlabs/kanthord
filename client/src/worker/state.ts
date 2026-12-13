import { isEvery } from "@kanthord/contracts/src/text.ts";
import { Commit } from "@kanthord/contracts/src/v1/agent.ts";
import type {
	CommandOutput,
	Platform,
} from "@kanthord/contracts/src/v1/platform.ts";
import { z } from "zod";
import { STATE_CHECK_FILE_LIMIT } from "../constant.ts";

export const StateKind = {
	git: "git",
} as const;
export type StateKind = (typeof StateKind)[keyof typeof StateKind];

export const notADescendantReason = "not_a_descendant";

const LeftEntry = z.object({
	entry: z.string(),
	path: z.string(),
	rule: z.string(),
});
export type LeftEntry = z.infer<typeof LeftEntry>;

export const CleanCommit = z.object({
	commit: z.string(),
	check: z.string(),
});
export type CleanCommit = z.infer<typeof CleanCommit>;

export const State = z.object({
	leftList: z.array(LeftEntry),
	leftCount: z.number(),
	reason: z.string().optional(),
	clean: CleanCommit.optional(),
});
export type State = z.infer<typeof State>;

export type StateCheck = (
	platform: Omit<Platform, "read">,
	commit: string,
) => Promise<State>;

const cleanHead = "clean ";
const checkPrefix = "/tmp/kanthord-state.";
const checkCharacter =
	"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const leftHead = "left ";
const unreadableHead = "unreadable";
const fieldSeparator = "\0";
const entryFieldCount = 2;
const statusLength = 3;

const gitScriptOf = (commit: string): string =>
	[
		"set -u",
		"export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null GIT_TERMINAL_PROMPT=0 LC_ALL=C",
		`position=${commit}`,
		`limit=${STATE_CHECK_FILE_LIMIT}`,
		"unreadable() { printf 'unreadable\\n%s' \"$1\"; exit 0; }",
		"last() { printf '%s\\n' \"$1\" | grep -m 1 '^fatal: ' || printf '%s\\n' \"$1\" | tail -n 1; }",
		'check=$(mktemp -d /tmp/kanthord-state.XXXXXX 2>&1) || unreadable "$(last "$check")"',
		"trap 'rm -rf \"$check\"' EXIT",
		'out=$(git init --quiet --bare --template= "$check" 2>&1) || unreadable "$(last "$out")"',
		'mkdir -p "$check/objects/info"',
		'echo /repository/objects > "$check/objects/info/alternates"',
		'out=$(git --git-dir="$check" fetch --quiet --no-tags /work +HEAD:refs/kanthord/head 2>&1) || unreadable "$(last "$out")"',
		'git --git-dir="$check" symbolic-ref HEAD refs/kanthord/head',
		'head=$(git --git-dir="$check" rev-parse --verify --quiet refs/kanthord/head) || unreadable head',
		`git --git-dir="$check" merge-base --is-ancestor "$position" HEAD 2>/dev/null || unreadable ${notADescendantReason}`,
		'export GIT_DIR="$check" GIT_WORK_TREE=/work GIT_INDEX_FILE="$check/index"',
		"set -- -c core.bare=false -c core.fsmonitor=false -c core.untrackedCache=false -c core.excludesFile=/dev/null -c core.quotePath=false -c status.renames=false",
		'out=$(git "$@" read-tree HEAD 2>&1) || unreadable "$(last "$out")"',
		'git "$@" status --porcelain=v1 -z --untracked-files=all --ignore-submodules=none > "$check/status" || unreadable status',
		'xargs -0 -r env printf \'%s\\0\\0\' < "$check/status" > "$check/entry"',
		'git "$@" status --porcelain=v1 -z --untracked-files=all --ignored=matching > "$check/all" || unreadable status',
		'grep -z "^!! " "$check/all" | cut -z -c4- > "$check/ignored"',
		`grep -qzE '(^.. |/)\\.gitignore$' "$check/all" || : > "$check/ignored"`,
		'out=$(git "$@" check-ignore -v --no-index -z --stdin < "$check/ignored" 2>&1 > "$check/rule")',
		'[ $? -le 1 ] || unreadable "$(last "$out")"',
		`xargs -0 -r -n 4 sh -c 'git -c core.bare=false -c core.fsmonitor=false -c core.excludesFile=/dev/null --literal-pathspecs ls-files --error-unmatch -- "$0" > /dev/null 2>&1 || env printf "!! %s\\0%s\\0" "$3" "$0"' < "$check/rule" >> "$check/entry"`,
		'count=$(( $(tr -cd "\\000" < "$check/entry" | wc -c) / 2 ))',
		'[ "$count" -eq 0 ] && { trap - EXIT; printf \'clean %s %s\' "$head" "$check"; exit 0; }',
		"printf 'left %s\\n' \"$count\"",
		'head -z -n $(( limit * 2 )) "$check/entry"',
	].join("\n");

const noState: State = {
	leftList: [],
	leftCount: 0,
	reason: undefined,
	clean: undefined,
};

export const isClean = (state: State): boolean =>
	z.parse(State, state).clean !== undefined;

const isCheck = (text: string): boolean =>
	text.startsWith(checkPrefix) &&
	text.length > checkPrefix.length &&
	isEvery(text.slice(checkPrefix.length), checkCharacter);

const cleanOf = (text: string): CleanCommit | undefined => {
	const [commit = "", check = "", ...rest] = text
		.slice(cleanHead.length)
		.split(" ");
	return rest.length === 0 && Commit.safeParse(commit).success && isCheck(check)
		? { commit, check }
		: undefined;
};

const entryListOf = (body: string): LeftEntry[] => {
	const fieldList = body.split(fieldSeparator).slice(0, -1);
	return Array.from(
		{ length: Math.floor(fieldList.length / entryFieldCount) },
		(_, position) => {
			const entry = fieldList[position * entryFieldCount] ?? "";
			return {
				entry,
				path: entry.slice(statusLength),
				rule: fieldList[position * entryFieldCount + 1] ?? "",
			};
		},
	);
};

const unexpected = (output: CommandOutput): Error =>
	new Error(
		`the state check of the kind git gave an unknown output: exit ${output.exitCode}, ${JSON.stringify(output.stdout.slice(0, 200))}`,
	);

const stateOf = (output: CommandOutput): State => {
	const text = output.stdout;
	if (output.exitCode !== 0) {
		throw unexpected(output);
	}
	const clean = text.startsWith(cleanHead) ? cleanOf(text) : undefined;
	if (clean !== undefined) {
		return { ...noState, clean };
	}
	const lineEnd = text.indexOf("\n");
	const head = text.slice(0, lineEnd);
	const body = text.slice(lineEnd + 1);
	if (lineEnd !== -1 && head === unreadableHead) {
		return { ...noState, reason: body };
	}
	const count = Number(head.slice(leftHead.length));
	const isLeft =
		lineEnd !== -1 &&
		head.startsWith(leftHead) &&
		Number.isInteger(count) &&
		count > 0;
	if (!isLeft) {
		throw unexpected(output);
	}
	return { ...noState, leftList: entryListOf(body), leftCount: count };
};

const checkGit: StateCheck = async (platform, commit) =>
	stateOf(await platform.run(gitScriptOf(commit)));

export const stateCheckByKind: ReadonlyMap<StateKind, StateCheck> = new Map([
	[StateKind.git, checkGit],
]);
