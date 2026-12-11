import { type ChildProcess, spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import {
	parseRepository,
	RepositoryError,
	RepositoryErrorCode,
} from "@kanthord/contracts/src/v1/repository.ts";
import { redactSecret } from "@kanthord/contracts/src/v1/secret.ts";

export interface PreparedRepository {
	copy: string;
	commit: string;
}

export interface RepositoryStore {
	prepare(
		binding: string | undefined,
		signal: AbortSignal,
	): Promise<PreparedRepository>;
}

interface GitResult {
	status: number;
	stdout: string;
	stderr: string;
}

interface CopyParams {
	address: string;
	position: string;
}

interface UpdateParams extends CopyParams {
	signal: AbortSignal;
}

const allowedProtocol = "file";
const keyLength = 16;
const positionSeparator = "#";
const copySuffix = ".git";
const gitOptionList = [
	"-c",
	"protocol.allow=never",
	"-c",
	`protocol.${allowedProtocol}.allow=always`,
];
const copySettingList = [
	["remote.origin.fetch", "+refs/heads/*:refs/heads/*"],
	["core.repositoryformatversion", "1"],
	["extensions.preciousObjects", "true"],
	["gc.auto", "0"],
	["maintenance.auto", "false"],
];

const gitEnvironment = (): NodeJS.ProcessEnv => ({
	PATH: process.env.PATH,
	HOME: process.env.HOME,
	GIT_CONFIG_NOSYSTEM: "1",
	GIT_CONFIG_GLOBAL: "/dev/null",
	GIT_TERMINAL_PROMPT: "0",
});

const stoppedReason = "the fetch was stopped";

const endGroup = (child: ChildProcess): void => {
	if (child.pid === undefined || child.exitCode !== null) {
		return;
	}
	try {
		process.kill(-child.pid, "SIGTERM");
	} catch {
		return;
	}
};

const git = (
	argumentList: string[],
	signal?: AbortSignal,
): Promise<GitResult> =>
	new Promise((settle) => {
		if (signal?.aborted === true) {
			settle({ status: -1, stdout: "", stderr: stoppedReason });
			return;
		}
		const child = spawn("git", [...gitOptionList, ...argumentList], {
			stdio: ["ignore", "pipe", "pipe"],
			env: gitEnvironment(),
			detached: true,
		});
		let stdout = "";
		let stderr = "";
		child.stdout.setEncoding("utf8");
		child.stderr.setEncoding("utf8");
		child.stdout.on("data", (chunk: string) => {
			stdout += chunk;
		});
		child.stderr.on("data", (chunk: string) => {
			stderr += chunk;
		});
		child.on("error", () => settle({ status: -1, stdout, stderr }));
		child.on("close", (status) =>
			settle({ status: status ?? -1, stdout, stderr }),
		);
		signal?.addEventListener("abort", () => endGroup(child), { once: true });
	});

const lastLineOf = (text: string): string =>
	text.trim().split("\n").at(-1) ?? "";

const fetchFailed = (result: GitResult): RepositoryError =>
	new RepositoryError(RepositoryErrorCode.fetchFailed, {
		detail: { reason: redactSecret(lastLineOf(result.stderr)) },
	});

const requireGit = (result: GitResult): GitResult => {
	if (result.status !== 0) {
		throw fetchFailed(result);
	}
	return result;
};

const keyOf = (address: string): string =>
	createHash("sha256").update(address).digest("hex").slice(0, keyLength);

const copyParamsOf = (binding: string | undefined): CopyParams => {
	if (binding === undefined) {
		throw new RepositoryError(RepositoryErrorCode.bindingMissing);
	}
	const repository = parseRepository(binding);
	if (repository.protocol !== allowedProtocol) {
		throw new RepositoryError(RepositoryErrorCode.protocolRefused, {
			detail: { protocol: repository.protocol },
		});
	}
	const text = binding.trim();
	return {
		address: text.slice(0, text.indexOf(positionSeparator)),
		position: repository.position,
	};
};

const configure = async (copy: string): Promise<void> => {
	for (const [key = "", value = ""] of copySettingList) {
		requireGit(await git(["-C", copy, "config", key, value]));
	}
};

const createCopy = async (
	copy: string,
	params: UpdateParams,
): Promise<void> => {
	const draft = `${copy}.draft-${randomUUID()}`;
	try {
		requireGit(
			await git(
				["clone", "--bare", "--quiet", "--", params.address, draft],
				params.signal,
			),
		);
		await configure(draft);
		renameSync(draft, copy);
	} finally {
		rmSync(draft, { recursive: true, force: true });
	}
};

const fetchCopy = async (copy: string, signal: AbortSignal): Promise<void> => {
	requireGit(
		await git(["-C", copy, "fetch", "--quiet", "--tags", "origin"], signal),
	);
};

const commitOf = async (copy: string, position: string): Promise<string> => {
	const result = await git([
		"-C",
		copy,
		"rev-parse",
		"--verify",
		"--quiet",
		"--end-of-options",
		`${position}^{commit}`,
	]);
	if (result.status !== 0) {
		throw new RepositoryError(RepositoryErrorCode.positionMissing, {
			detail: { position },
		});
	}
	return result.stdout.trim();
};

export class FileRepositoryStore implements RepositoryStore {
	readonly #directory: string;
	readonly #lockByKey = new Map<string, Promise<unknown>>();

	constructor(directory: string) {
		this.#directory = directory;
	}

	async prepare(
		binding: string | undefined,
		signal: AbortSignal,
	): Promise<PreparedRepository> {
		const params = { ...copyParamsOf(binding), signal };
		const key = keyOf(params.address);
		const copy = join(this.#directory, `${key}${copySuffix}`);
		const before = this.#lockByKey.get(key) ?? Promise.resolve();
		const prepared = before
			.catch(() => undefined)
			.then(() => this.#update(copy, params));
		this.#lockByKey.set(key, prepared);
		return prepared;
	}

	async #update(
		copy: string,
		params: UpdateParams,
	): Promise<PreparedRepository> {
		mkdirSync(this.#directory, { recursive: true });
		if (!existsSync(copy)) {
			await createCopy(copy, params);
		}
		await fetchCopy(copy, params.signal);
		return { copy, commit: await commitOf(copy, params.position) };
	}
}
