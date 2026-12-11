import {
	ContainerPlatform,
	removeWorkerContainer,
	requireContainer,
} from "@kanthord/agent/src/platform.ts";
import type { GitIdentity } from "@kanthord/contracts/src/v1/agent.ts";
import type { PlatformConfig } from "@kanthord/contracts/src/v1/client.ts";
import {
	type Platform,
	type PlatformFactory,
	PlatformKind,
	PlatformParams,
} from "@kanthord/contracts/src/v1/platform.ts";
import { HEARTBEAT_GRACE_SECOND, LEASE_LIMIT_SECOND } from "./constant.ts";

export interface ClientPlatformFactoryParams {
	config: PlatformConfig;
	git: GitIdentity;
	workerId: string;
}

const timeLimitSecond = LEASE_LIMIT_SECOND + HEARTBEAT_GRACE_SECOND;

export class ClientPlatformFactory implements PlatformFactory {
	readonly #params: ClientPlatformFactoryParams;

	constructor(params: ClientPlatformFactoryParams) {
		this.#params = params;
	}

	async removeLeft(): Promise<void> {
		await removeWorkerContainer(this.#params.workerId);
	}

	async ready(): Promise<PlatformKind> {
		await requireContainer(this.#params.config.container?.network);
		return PlatformKind.container;
	}

	create(_kind: PlatformKind, value: PlatformParams): Omit<Platform, "read"> {
		const params = PlatformParams.parse(value);
		return new ContainerPlatform({
			name: params.name,
			directory: params.directory,
			session: params.session,
			mounts: [],
			network: this.#params.config.container?.network,
			repository: params.repository,
			output: params.output,
			git: this.#params.git,
			worker: this.#params.workerId,
			timeLimitSecond,
		});
	}
}
