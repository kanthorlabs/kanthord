import {
	ContainerPlatform,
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

export class ClientPlatformFactory implements PlatformFactory {
	readonly #config: PlatformConfig;
	readonly #git: GitIdentity;

	constructor(config: PlatformConfig, git: GitIdentity) {
		this.#config = config;
		this.#git = git;
	}

	async ready(): Promise<PlatformKind> {
		await requireContainer(this.#config.container?.network);
		return PlatformKind.container;
	}

	create(_kind: PlatformKind, value: PlatformParams): Omit<Platform, "read"> {
		const params = PlatformParams.parse(value);
		return new ContainerPlatform({
			name: params.name,
			directory: params.directory,
			session: params.session,
			mounts: [],
			network: this.#config.container?.network,
			repository: params.repository,
			output: params.output,
			git: this.#git,
		});
	}
}
