import { createHash, randomUUID } from "node:crypto";
import { access, mkdir, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { withMethod } from "@kanthord/contracts/src/method.ts";
import { Limit } from "@kanthord/contracts/src/parallel.ts";
import { Text } from "@kanthord/contracts/src/text.ts";
import {
	parseRepository,
	RepositoryError,
	RepositoryErrorCode,
} from "@kanthord/contracts/src/v1/repository.ts";
import { z } from "zod";
import { allowedProtocol, git, requireGit, Signal } from "./git.ts";
import {
	type Published,
	PublishParams,
	publishBundle,
} from "./repository-publish.ts";

export interface PreparedRepository {
	copy: string;
	commit: string;
	position: string;
}

export interface RepositoryStore {
	prepare(
		binding: string | undefined,
		signal: AbortSignal,
	): Promise<PreparedRepository>;
	requireBranch(branch: string): Promise<void>;
	publish(params: PublishParams): Promise<Published>;
}

export const RepositoryStore = withMethod<RepositoryStore>([
	"prepare",
	"requireBranch",
	"publish",
]);

interface CopyParams {
	address: string;
	position: string;
}

interface UpdateParams extends CopyParams {
	signal: AbortSignal;
}

const keyLength = 16;
const positionSeparator = "#";
const copySuffix = ".git";
const cloneSettingList = [
	"extensions.preciousObjects=true",
	"gc.auto=0",
	"maintenance.auto=false",
];
const copySettingList = [
	["remote.origin.fetch", "+refs/heads/*:refs/heads/*"],
	["core.repositoryformatversion", "1"],
];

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
				[
					"clone",
					"--bare",
					"--quiet",
					...cloneSettingList.map((setting) => `--config=${setting}`),
					"--",
					params.address,
					draft,
				],
				params.signal,
			),
		);
		await configure(draft);
		await rename(draft, copy);
	} finally {
		await rm(draft, { recursive: true, force: true });
	}
};

const isPresent = async (path: string): Promise<boolean> => {
	try {
		await access(path);
		return true;
	} catch {
		return false;
	}
};

const fetchCopy = async (copy: string, signal: AbortSignal): Promise<void> => {
	requireGit(
		await git(["-C", copy, "fetch", "--quiet", "--tags", "origin"], signal),
	);
};

const refreshCopy = async (
	copy: string,
	params: UpdateParams,
): Promise<void> => {
	if (await isPresent(copy)) {
		await fetchCopy(copy, params.signal);
		return;
	}
	await createCopy(copy, params);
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
	readonly #limitByCopy = new Map<string, Limit>();

	constructor(directory: string) {
		this.#directory = z.parse(Text, directory);
	}

	async prepare(
		binding: string | undefined,
		signal: AbortSignal,
	): Promise<PreparedRepository> {
		const params = {
			...copyParamsOf(z.parse(Text.optional(), binding)),
			signal: z.parse(Signal, signal),
		};
		const copy = join(this.#directory, `${keyOf(params.address)}${copySuffix}`);
		using _slot = await this.#limitOf(copy).take();
		return await this.#update(copy, params);
	}

	async requireBranch(name: string): Promise<void> {
		const branch = z.parse(Text, name);
		await mkdir(this.#directory, { recursive: true });
		const result = await git([
			"-C",
			this.#directory,
			"check-ref-format",
			"--branch",
			branch,
		]);
		if (result.status !== 0 || result.stdout.trim() !== branch) {
			throw new RepositoryError(RepositoryErrorCode.branchMalformed, {
				detail: { branch },
			});
		}
	}

	async publish(params: PublishParams): Promise<Published> {
		z.parse(PublishParams, params);
		using _slot = await this.#limitOf(params.copy).take();
		return await publishBundle(params);
	}

	#limitOf(copy: string): Limit {
		const limit = this.#limitByCopy.get(copy) ?? new Limit(1);
		this.#limitByCopy.set(copy, limit);
		return limit;
	}

	async #update(
		copy: string,
		params: UpdateParams,
	): Promise<PreparedRepository> {
		await mkdir(this.#directory, { recursive: true });
		await refreshCopy(copy, params);
		return {
			copy,
			commit: await commitOf(copy, params.position),
			position: params.position,
		};
	}
}
