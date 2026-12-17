import { spawn } from "node:child_process";
import {
	type GitHost,
	GitHostConfig,
	GitHostError,
	GitHostErrorCode,
	GitHostKind,
	gitHostVariable,
	type Pr,
	PrInput,
	PrState,
	type PrView,
	PrViewInput,
} from "@kanthord/contracts/src/v1/git-host.ts";
import { redactSecret } from "@kanthord/contracts/src/v1/secret.ts";
import { isWebUrl } from "@kanthord/contracts/src/v1/url.ts";
import { z } from "zod";

interface GhResult {
	status: number;
	stdout: string;
	stderr: string;
}

interface GhParams {
	input?: string;
	env: NodeJS.ProcessEnv;
}

const missingReason = "gh is not on the path";
const linkReason = "gh gave no link of a pr";

const OpenPrList = z.array(z.looseObject({ url: z.string() }));

const GhPrView = z.looseObject({
	url: z.string(),
	state: z.enum(["OPEN", "CLOSED", "MERGED"]),
});

const stateByGhState: Record<z.infer<typeof GhPrView>["state"], PrState> = {
	OPEN: PrState.open,
	CLOSED: PrState.closed,
	MERGED: PrState.merged,
};

const viewReason = "gh gave no state of a pr";

const lastLineOf = (text: string): string =>
	text.trim().split("\n").at(-1) ?? "";

const gh = (argumentList: string[], params: GhParams): Promise<GhResult> =>
	new Promise((settle) => {
		const child = spawn("gh", argumentList, {
			stdio: ["pipe", "pipe", "pipe"],
			detached: true,
			env: params.env,
		});
		let stdout = "";
		let stderr = "";
		child.stdout.setEncoding("utf8");
		child.stderr.setEncoding("utf8");
		child.stdin.on("error", () => undefined);
		child.stdout.on("data", (chunk: string) => {
			stdout += chunk;
		});
		child.stderr.on("data", (chunk: string) => {
			stderr += chunk;
		});
		child.on("error", () =>
			settle({ status: -1, stdout, stderr: missingReason }),
		);
		child.on("close", (status) =>
			settle({ status: status ?? -1, stdout, stderr }),
		);
		child.stdin.end(params.input ?? "");
	});

const failedOf = (reason: string): GitHostError =>
	new GitHostError(GitHostErrorCode.prFailed, {
		detail: { reason: redactSecret(reason) },
	});

const requireGh = (result: GhResult): GhResult => {
	if (result.status !== 0) {
		throw failedOf(lastLineOf(result.stderr) || lastLineOf(result.stdout));
	}
	return result;
};

const linkOf = (text: string): string => {
	const link = lastLineOf(text);
	if (!isWebUrl(link)) {
		throw failedOf(linkReason);
	}
	return link;
};

const jsonOf = (text: string): unknown => {
	try {
		return JSON.parse(text);
	} catch {
		return undefined;
	}
};

const openLinkOf = (text: string): string | undefined => {
	const parsed = OpenPrList.safeParse(jsonOf(text));
	if (!parsed.success) {
		throw failedOf(linkReason);
	}
	return parsed.data[0]?.url;
};

const environmentOf = (variable: string | undefined): NodeJS.ProcessEnv =>
	variable === undefined
		? process.env
		: { ...process.env, [gitHostVariable.github]: process.env[variable] };

export class GhGitHost implements GitHost {
	readonly kind = GitHostKind.github;
	readonly #env: NodeJS.ProcessEnv;

	constructor(variable: string | undefined) {
		this.#env = environmentOf(z.parse(z.string().optional(), variable));
	}

	async pr(value: PrInput): Promise<Pr> {
		const input = z.parse(PrInput, value);
		const listed = requireGh(
			await gh(
				[
					"pr",
					"list",
					"--repo",
					input.repository,
					"--head",
					input.head,
					"--state",
					"open",
					"--json",
					"url",
					"--limit",
					"1",
				],
				{ env: this.#env },
			),
		);
		const open = openLinkOf(listed.stdout);
		const common = [
			"--repo",
			input.repository,
			"--base",
			input.base,
			"--title",
			input.title,
			"--body-file",
			"-",
		];
		if (open !== undefined) {
			requireGh(
				await gh(["pr", "edit", open, ...common], {
					input: input.body,
					env: this.#env,
				}),
			);
			return { link: linkOf(open) };
		}
		const created = requireGh(
			await gh(["pr", "create", ...common, "--head", input.head], {
				input: input.body,
				env: this.#env,
			}),
		);
		return { link: linkOf(created.stdout) };
	}

	async view(value: PrViewInput): Promise<PrView> {
		const input = z.parse(PrViewInput, value);
		const viewed = requireGh(
			await gh(["pr", "view", input.link, "--json", "state,url"], {
				env: this.#env,
			}),
		);
		return viewOf(viewed.stdout);
	}
}

const viewOf = (text: string): PrView => {
	const parsed = GhPrView.safeParse(jsonOf(text));
	if (!parsed.success) {
		throw failedOf(viewReason);
	}
	return {
		link: linkOf(parsed.data.url),
		state: stateByGhState[parsed.data.state],
	};
};

export const requireGitHostVariable = (
	value: GitHostConfig | undefined,
): void => {
	const config = z.parse(GitHostConfig.optional(), value);
	const name = config?.github?.variable;
	if (name === undefined || process.env[name] !== undefined) {
		return;
	}
	throw new GitHostError(GitHostErrorCode.variableMissing, {
		detail: { name },
	});
};

export const gitHostMapOf = (
	value: GitHostConfig | undefined,
): ReadonlyMap<GitHostKind, GitHost> => {
	const config = z.parse(GitHostConfig.optional(), value);
	return new Map([
		[GitHostKind.github, new GhGitHost(config?.github?.variable)],
	]);
};
