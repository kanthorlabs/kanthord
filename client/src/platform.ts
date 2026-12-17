import {
	ContainerPlatform,
	removeWorkerContainer,
	requireContainer,
} from "@kanthord/agent/src/platform.ts";
import {
	HEARTBEAT_GRACE_SECOND,
	PlatformConfig,
} from "@kanthord/contracts/src/v1/client.ts";
import { GitIdentity } from "@kanthord/contracts/src/v1/git-identity.ts";
import {
	type Platform,
	type PlatformFactory,
	PlatformKind,
	PlatformParams,
} from "@kanthord/contracts/src/v1/platform.ts";
import { z } from "zod";
import { LEASE_LIMIT_SECOND } from "./constant.ts";

const ClientPlatformFactoryParams = z.object({
	config: PlatformConfig,
	git: GitIdentity,
	workerId: z.string(),
});
export type ClientPlatformFactoryParams = z.infer<
	typeof ClientPlatformFactoryParams
>;

const timeLimitSecond = LEASE_LIMIT_SECOND + HEARTBEAT_GRACE_SECOND;

export class ClientPlatformFactory implements PlatformFactory {
	readonly #params: ClientPlatformFactoryParams;

	constructor(params: ClientPlatformFactoryParams) {
		z.parse(ClientPlatformFactoryParams, params);
		this.#params = params;
	}

	async removeLeft(): Promise<void> {
		await removeWorkerContainer(this.#params.workerId);
	}

	async ready(): Promise<PlatformKind> {
		await requireContainer(this.#params.config.container?.network);
		return PlatformKind.container;
	}

	create(_kind: PlatformKind, value: PlatformParams): Platform {
		const params = z.parse(PlatformParams, value);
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
			memoryLimitMegabyte: params.memoryLimitMegabyte,
			cpuLimit: params.cpuLimit,
			credential: this.#params.config.container?.credential,
		});
	}
}
