import type { Execution } from "@kanthord/contracts/src/v1/execution.ts";
import { Selector } from "@kanthord/contracts/src/v1/label.ts";
import {
	CloseInput,
	type Heartbeat,
	HeartbeatInput,
	type Mission,
	type MissionEvidence,
	type MissionExecution,
	OpenInput,
	ReleaseInput,
} from "@kanthord/contracts/src/v1/mission.ts";
import type { Outcome } from "@kanthord/contracts/src/v1/outcome.ts";
import type { Task } from "@kanthord/contracts/src/v1/task.ts";
import { z } from "zod";
import { FileEvidence } from "./mission-evidence.ts";
import { dataOf, FileRoot } from "./mission-root.ts";
import { type EndedExecution, FileStore, Variant } from "./mission-store.ts";

const FileMissionParams = z.object({
	root: z.string(),
	workerId: z.string(),
	directory: z.string(),
});
export type FileMissionParams = z.infer<typeof FileMissionParams>;

const Store = z.instanceof(FileStore);

class FileExecution implements MissionExecution {
	readonly #store: FileStore;

	constructor(store: FileStore) {
		this.#store = z.parse(Store, store);
	}

	async open(input: OpenInput): Promise<Execution> {
		return this.#store.open(dataOf(z.safeParse(OpenInput, input)));
	}

	async close(input: CloseInput): Promise<Execution> {
		return this.#store.close(dataOf(z.safeParse(CloseInput, input)));
	}

	async heartbeat(input: HeartbeatInput): Promise<Heartbeat> {
		return this.#store.heartbeat(dataOf(z.safeParse(HeartbeatInput, input)));
	}
}

export class FileMission implements Mission {
	readonly execution: MissionExecution;
	readonly evidence: MissionEvidence;
	readonly #store: FileStore;

	constructor(value: FileMissionParams) {
		const params = z.parse(FileMissionParams, value);
		const root = new FileRoot({ path: params.root, isLeftReported: true });
		const evidence = new FileEvidence(root);
		this.#store = new FileStore({
			root,
			evidence,
			workerId: params.workerId,
			directory: params.directory,
		});
		this.execution = new FileExecution(this.#store);
		this.evidence = evidence;
	}

	async acquire(selector: Selector): Promise<Task | undefined> {
		return this.#store.acquire(dataOf(z.safeParse(Selector, selector)));
	}

	async release(input: ReleaseInput): Promise<Outcome> {
		return this.#store.release(dataOf(z.safeParse(ReleaseInput, input)));
	}

	endLeft(variant: Variant): Promise<EndedExecution[]> {
		return this.#store.endLeft(z.parse(Variant, variant));
	}
}
