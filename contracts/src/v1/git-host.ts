import { z } from "zod";
import { KanthordError } from "../error.ts";
import { withMethod } from "../method.ts";
import { digit, isEvery, letter, Text } from "../text.ts";
import { VariableName } from "./agent.ts";
import { asLine, type ReasonOf, trimmed } from "./reason.ts";
import { parseRepository, type Repository } from "./repository.ts";
import { hasCredential, isWebUrl, WebUrl } from "./url.ts";

export class GitHostError extends KanthordError {}

export const GitHostErrorCode = {
	prFailed: "error.git_host.pr.failed",
	prTerminal: "error.git_host.pr.terminal",
	variableMissing: "error.git_host.variable.missing",
} as const;
export type GitHostErrorCode =
	(typeof GitHostErrorCode)[keyof typeof GitHostErrorCode];

export const GitHostKind = {
	github: "github",
} as const;
export type GitHostKind = (typeof GitHostKind)[keyof typeof GitHostKind];

export const GithubImplementation = {
	gh: "gh",
} as const;
export type GithubImplementation =
	(typeof GithubImplementation)[keyof typeof GithubImplementation];

export const GithubConfig = z.strictObject({
	kind: z.enum(GithubImplementation),
	variable: VariableName.optional(),
});
export type GithubConfig = z.infer<typeof GithubConfig>;

export const GitHostConfig = z.strictObject({
	github: GithubConfig.optional(),
});
export type GitHostConfig = z.infer<typeof GitHostConfig>;

export const gitHostVariable = {
	[GitHostKind.github]: "GH_TOKEN",
} as const satisfies Record<GitHostKind, string>;

export const githubRepositoryKey = "github.repository";

const githubHost = "github.com";
const githubProtocol = "ssh";
const githubUserList = ["", "git"];
const githubPortList = ["", "22"];
const gitSuffix = ".git";
const githubPartCharacter = `${letter}${digit}-_.`;
const githubPartCount = 2;

const isGithubPart = (part: string): boolean =>
	part !== "" &&
	part !== "." &&
	part !== ".." &&
	isEvery(part, githubPartCharacter);

const repositoryOf = (text: string): Repository | undefined => {
	try {
		return parseRepository(text);
	} catch {
		return undefined;
	}
};

const isGithub = (repository: Repository): boolean =>
	repository.protocol === githubProtocol &&
	repository.host === githubHost &&
	githubUserList.includes(repository.user) &&
	githubPortList.includes(repository.port);

const githubPathOf = (repository: Repository): string | undefined => {
	const rest = repository.path.slice(1);
	const path = rest.endsWith(gitSuffix)
		? rest.slice(0, -gitSuffix.length)
		: rest;
	const partList = path.split("/");
	return isGithub(repository) &&
		partList.length === githubPartCount &&
		partList.every(isGithubPart)
		? path
		: undefined;
};

export const githubRepositoryOf = (text: string): string | undefined => {
	const repository = repositoryOf(z.parse(Text, text));
	const path = repository === undefined ? undefined : githubPathOf(repository);
	return path === undefined ? undefined : `${githubHost}/${path}`;
};

export const githubRepositoryReasonOf: ReasonOf = (text) => {
	const input = z.parse(Text, text);
	if (githubRepositoryOf(input) !== undefined) {
		return undefined;
	}
	return isWebUrl(input) && hasCredential(input)
		? "credential_in_url"
		: "malformed_github_repository";
};

export const PrInput = z.strictObject({
	repository: trimmed().min(1),
	base: trimmed().min(1),
	head: trimmed().min(1),
	title: asLine(trimmed().min(1)),
	body: z.string(),
});
export type PrInput = z.infer<typeof PrInput>;

export interface Pr {
	link: string;
}

export const PrState = {
	open: "open",
	closed: "closed",
	merged: "merged",
} as const;
export type PrState = (typeof PrState)[keyof typeof PrState];

export interface PrView {
	link: string;
	state: PrState;
}

export const PrViewInput = z.strictObject({
	link: WebUrl,
});
export type PrViewInput = z.infer<typeof PrViewInput>;

export interface GitHost {
	readonly kind: GitHostKind;
	pr(input: PrInput): Promise<Pr>;
	view(input: PrViewInput): Promise<PrView>;
}

export const GitHost = withMethod<GitHost>(["pr", "view"]);
