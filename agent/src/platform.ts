import { randomUUID } from "node:crypto";
import { Text } from "@kanthord/contracts/src/text.ts";
import {
	ContainerError,
	ContainerPlatformParams,
	ErrorCode,
	type GitIdentity,
	MountTarget,
	type RepositoryCopy,
	stopLimitSecond,
} from "@kanthord/contracts/src/v1/agent.ts";
import { idOf } from "@kanthord/contracts/src/v1/id.ts";
import {
	FileOutputSource,
	type Output,
	OutputErrorCode,
	OutputFileError,
} from "@kanthord/contracts/src/v1/output.ts";
import {
	type Agent,
	AgentParams,
	type CommandOutput,
	type Platform,
	PlatformKind,
	READ_LIMIT_BYTE,
} from "@kanthord/contracts/src/v1/platform.ts";
import {
	RepositoryError,
	RepositoryErrorCode,
} from "@kanthord/contracts/src/v1/repository.ts";
import { z } from "zod";
import { ContainerAgent, readNothing } from "./agent.ts";
import { execTail } from "./command-output.ts";
import { dataOf } from "./error.ts";
import {
	type CheckedMount,
	checkedMountListOf,
	mountArgumentListOf,
} from "./mount.ts";
import {
	imageName,
	labelKey,
	lastLineOf,
	podman,
	podmanByte,
	removeContainer,
	removeLabeled,
	requireAnswer,
	unavailable,
	workerLabelKey,
} from "./podman.ts";

interface CreateParams {
	image: string;
	mountList: CheckedMount[];
}

const anonymousPrefix = "kanthord-agent-";
const memoryLimit = "1g";
const takenReason = "already in use";
const waitCommand = ["--entrypoint", "sleep"];
const waitArgument = "infinity";
const identityNameKey = "user.name";
const identityEmailKey = "user.email";
const readScript = `test -f "$1" && test ! -L "$1" && exec head -c ${READ_LIMIT_BYTE + 1} "$1"`;
const readScriptName = "read";

const requireImage = async (image: string): Promise<void> => {
	const result = requireAnswer(await podman(["image", "exists", image]));
	if (result.status !== 0) {
		throw new ContainerError(ErrorCode.imageMissing, { detail: { image } });
	}
};

export const removeWorkerContainer = async (
	workerId: string,
): Promise<void> => {
	await removeLabeled(`${workerLabelKey}=${z.parse(idOf("worker"), workerId)}`);
};

export const requireContainer = async (
	network: string | undefined,
): Promise<void> => {
	const name = z.parse(Text.optional(), network);
	await requireImage(imageName());
	await requireNetwork(name);
};

const isRunning = async (name: string): Promise<boolean> => {
	const result = await podman([
		"inspect",
		"--format",
		"{{.State.Running}}",
		name,
	]);
	return result.status === 0 && result.stdout.trim() === "true";
};

const missingDirectoryReason = "ENOENT";

const requireOutputDirectory = (output: string | undefined): string => {
	if (output === undefined) {
		throw new OutputFileError(OutputErrorCode.fileMissing, {
			detail: { reason: missingDirectoryReason },
		});
	}
	return output;
};

const cloneFailed = (reason: string): RepositoryError =>
	new RepositoryError(RepositoryErrorCode.cloneFailed, {
		detail: { reason },
	});

const requireNetwork = async (network: string | undefined): Promise<void> => {
	if (network === undefined) {
		return;
	}
	const result = requireAnswer(await podman(["network", "exists", network]));
	if (result.status !== 0) {
		throw new ContainerError(ErrorCode.networkUnknown, {
			detail: { network },
		});
	}
};

export class ContainerPlatform implements Platform {
	readonly kind = PlatformKind.container;
	readonly #params: ContainerPlatformParams;
	readonly #name: string;
	readonly #image: string;
	#isCreated = false;
	#isStopRequested = false;
	#starting: Promise<void> | undefined;
	#stopping: Promise<void> | undefined;

	constructor(params: ContainerPlatformParams) {
		this.#params = dataOf(z.safeParse(ContainerPlatformParams, params));
		this.#name = this.#params.name ?? `${anonymousPrefix}${randomUUID()}`;
		this.#image = imageName();
	}

	start(): Promise<void> {
		if (this.#isStopRequested) {
			return Promise.resolve();
		}
		this.#starting ??= this.#create();
		return this.#starting;
	}

	agent(params: AgentParams<never>): Agent<undefined>;
	agent<T extends Output>(params: AgentParams<T>): Agent<T>;
	agent<T extends Output>(params: AgentParams<T>): Agent<T> | Agent<undefined> {
		z.parse(AgentParams, params);
		const definition = params.output;
		if (definition === undefined) {
			return new ContainerAgent({
				name: this.#name,
				image: this.#image,
				read: readNothing,
			});
		}
		const source = new FileOutputSource(
			definition,
			requireOutputDirectory(this.#params.output),
		);
		return new ContainerAgent({
			name: this.#name,
			image: this.#image,
			read: (location) => source.read(location ?? ""),
		});
	}

	async run(command: string): Promise<CommandOutput> {
		const script = z.parse(Text, command);
		const result = await execTail([
			"exec",
			"--workdir",
			MountTarget.directory,
			this.#name,
			"sh",
			"-c",
			script,
		]);
		const { isMissing, ...output } = result;
		if (isMissing || output.exitCode < 0) {
			throw unavailable({
				status: null,
				stdout: "",
				stderr: output.stderr,
				isMissing,
			});
		}
		if (output.exitCode !== 0 && !(await isRunning(this.#name))) {
			throw unavailable({
				status: output.exitCode,
				stdout: "",
				stderr: output.stderr,
				isMissing,
			});
		}
		return output;
	}

	async read(path: string): Promise<Buffer> {
		const file = z.parse(Text, path);
		const result = await podmanByte([
			"exec",
			this.#name,
			"sh",
			"-c",
			readScript,
			readScriptName,
			file,
		]);
		if (result.isMissing || result.status === null) {
			throw unavailable({ ...result, stdout: "" });
		}
		if (result.status !== 0 && !(await isRunning(this.#name))) {
			throw unavailable({ ...result, stdout: "" });
		}
		if (result.status !== 0) {
			throw new ContainerError(ErrorCode.readNotAFile, { detail: { path } });
		}
		if (result.stdout.length > READ_LIMIT_BYTE) {
			throw new ContainerError(ErrorCode.readTooLarge);
		}
		return result.stdout;
	}

	async stop(): Promise<void> {
		this.#isStopRequested = true;
		this.#stopping ??= this.#remove();
		await this.#stopping;
	}

	async #create(): Promise<void> {
		const mountList = await checkedMountListOf(this.#params);
		await requireImage(this.#image);
		await requireNetwork(this.#params.network);
		await this.#run({ image: this.#image, mountList });
		this.#isCreated = true;
		await this.#clone(this.#params.repository);
	}

	async #clone(repository: RepositoryCopy | undefined): Promise<void> {
		if (repository === undefined) {
			return;
		}
		const clone = await podman([
			"exec",
			this.#name,
			"git",
			"clone",
			"--quiet",
			"--shared",
			"--no-checkout",
			MountTarget.repository,
			MountTarget.directory,
		]);
		if (clone.status !== 0) {
			throw cloneFailed(lastLineOf(clone.stderr));
		}
		const checkout = await podman([
			"exec",
			"--workdir",
			MountTarget.directory,
			this.#name,
			"git",
			"checkout",
			"--quiet",
			"--detach",
			repository.commit,
		]);
		if (checkout.status !== 0) {
			throw cloneFailed(lastLineOf(checkout.stderr));
		}
		await this.#writeIdentity(this.#params.git);
	}

	async #writeIdentity(git: GitIdentity | undefined): Promise<void> {
		if (git === undefined) {
			return;
		}
		for (const { key, value } of [
			{ key: identityNameKey, value: git.name },
			{ key: identityEmailKey, value: git.email },
		]) {
			const result = await podman([
				"exec",
				"--workdir",
				MountTarget.directory,
				this.#name,
				"git",
				"config",
				"--local",
				key,
				value,
			]);
			if (result.status !== 0) {
				throw new Error(
					`git config ${key} failed in ${MountTarget.directory}: ${lastLineOf(result.stderr)}`,
				);
			}
		}
	}

	async #run(params: CreateParams): Promise<void> {
		const result = await podman(this.#runArgumentListOf(params));
		if (result.status === 0) {
			return;
		}
		if (!result.isMissing && result.stderr.includes(takenReason)) {
			throw new ContainerError(ErrorCode.nameTaken, {
				detail: { name: this.#params.name },
			});
		}
		await podman(["rm", "--force", "--ignore", this.#name]);
		throw unavailable(result);
	}

	#runArgumentListOf(params: CreateParams): string[] {
		const network = this.#params.network;
		const worker = this.#params.worker;
		const timeLimit = this.#params.timeLimitSecond;
		return [
			"run",
			"--detach",
			"--init",
			"--rm",
			"--http-proxy=false",
			"--name",
			this.#name,
			"--label",
			`${labelKey}=${this.#params.name ?? ""}`,
			...(worker === undefined
				? []
				: ["--label", `${workerLabelKey}=${worker}`]),
			...(timeLimit === undefined ? [] : ["--timeout", String(timeLimit)]),
			"--stop-timeout",
			String(stopLimitSecond),
			"--memory",
			memoryLimit,
			"--memory-swap",
			memoryLimit,
			...(network === undefined ? [] : ["--network", network]),
			...mountArgumentListOf(params.mountList),
			...waitCommand,
			params.image,
			waitArgument,
		];
	}

	async #remove(): Promise<void> {
		await this.#starting?.catch(() => undefined);
		if (this.#isCreated) {
			await removeContainer(this.#name);
		}
	}
}
