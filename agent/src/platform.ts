import { randomUUID } from "node:crypto";
import {
	ContainerError,
	ContainerPlatformParams,
	ErrorCode,
	stopLimitSecond,
} from "@kanthord/contracts/src/v1/agent.ts";
import {
	type Agent,
	type AgentParams,
	type Platform,
	PlatformKind,
} from "@kanthord/contracts/src/v1/platform.ts";
import { ContainerAgent } from "./agent.ts";
import { checkedOf } from "./error.ts";
import {
	type CheckedMount,
	checkedMountListOf,
	mountArgumentListOf,
} from "./mount.ts";
import {
	imageName,
	labelKey,
	podman,
	removeContainer,
	requireAnswer,
	unavailable,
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

const requireImage = async (image: string): Promise<void> => {
	const result = requireAnswer(await podman(["image", "exists", image]));
	if (result.status !== 0) {
		throw new ContainerError(ErrorCode.imageMissing, { detail: { image } });
	}
};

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

export class ContainerPlatform implements Omit<Platform, "run" | "read"> {
	readonly kind = PlatformKind.container;
	readonly #params: ContainerPlatformParams;
	readonly #name: string;
	readonly #image: string;
	#isCreated = false;
	#isStopRequested = false;
	#starting: Promise<void> | undefined;
	#stopping: Promise<void> | undefined;

	constructor(params: ContainerPlatformParams) {
		this.#params = checkedOf(ContainerPlatformParams, params);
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

	agent(_params: AgentParams<never>): Agent<undefined> {
		return new ContainerAgent({ name: this.#name, image: this.#image });
	}

	async stop(): Promise<void> {
		this.#isStopRequested = true;
		this.#stopping ??= this.#remove();
		await this.#stopping;
	}

	async #create(): Promise<void> {
		const mountList = checkedMountListOf(this.#params);
		await requireImage(this.#image);
		await requireNetwork(this.#params.network);
		await this.#run({ image: this.#image, mountList });
		this.#isCreated = true;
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
