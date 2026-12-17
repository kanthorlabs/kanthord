import { z } from "zod";
import { KanthordError } from "../error.ts";
import { jsonPlaceOf } from "../json.ts";
import { Text } from "../text.ts";
import { NetworkName, OptionText } from "./agent.ts";
import { BranchPattern } from "./branch.ts";
import { CpuLimit, ImageDirectory, MemoryLimitMegabyte } from "./container.ts";
import { GitHostConfig } from "./git-host.ts";
import { GitIdentity } from "./git-identity.ts";
import { Selector } from "./label.ts";
import { AbsolutePath } from "./path.ts";
import { Llm, PlatformKind, platformSchema } from "./platform.ts";
import { contractVersion, forbiddenKeyPathListOf } from "./record.ts";
import { isRepositoryAddress } from "./repository.ts";

export class ClientError extends KanthordError {}

export const ClientErrorCode = {
	configMissing: "error.client.config.missing",
	configInvalid: "error.client.config.invalid",
	platformMissing: "error.client.platform.missing",
	workerMissing: "error.client.worker.missing",
	directoryInvalid: "error.client.directory.invalid",
	directoryBusy: "error.client.directory.busy",
	stopTimeout: "error.client.stop.timeout",
	executionUnexpected: "error.worker.execution.unexpected",
	directoryUncommitted: "error.execution.directory.uncommitted",
	directoryUnreadable: "error.execution.directory.unreadable",
	clientStopped: "error.execution.client.stopped",
	lockLost: "error.execution.client.lock_lost",
	taskPaused: "error.execution.task.paused",
} as const;
export type ClientErrorCode =
	(typeof ClientErrorCode)[keyof typeof ClientErrorCode];

export const MissionKind = {
	file: "file",
} as const;
export type MissionKind = (typeof MissionKind)[keyof typeof MissionKind];

export const WorkerKind = {
	coder: "coder",
} as const;
export type WorkerKind = (typeof WorkerKind)[keyof typeof WorkerKind];

export const ContainerConfig = z.strictObject({
	network: NetworkName.optional(),
	credential: AbsolutePath.optional(),
	image_directory: ImageDirectory.optional(),
	memory_limit_megabyte: MemoryLimitMegabyte.optional(),
	cpu_limit: CpuLimit.optional(),
});
export type ContainerConfig = z.infer<typeof ContainerConfig>;

export const PlatformConfig = z.strictObject({
	container: ContainerConfig.optional(),
});
export type PlatformConfig = z.infer<typeof PlatformConfig>;

export const WorkerConfig = z.strictObject({
	kind: z.enum(WorkerKind),
	selector: Selector,
});
export type WorkerConfig = z.infer<typeof WorkerConfig>;

export const ClientGit = GitIdentity.extend({
	host: GitHostConfig.optional(),
});
export type ClientGit = z.infer<typeof ClientGit>;

export const RepositoryConfig = z.strictObject({
	branch: BranchPattern,
});
export type RepositoryConfig = z.infer<typeof RepositoryConfig>;

export const HEARTBEAT_GRACE_SECOND = 60;
export const HEARTBEAT_PERIOD_SECOND = 10;
export const ACQUIRE_PERIOD_SECOND = 10;
export const CLIENT_LOCK_RENEW_SECOND = 10;
export const CLIENT_LOCK_WINDOW_SECOND = 60;
export const CLIENT_STOP_LIMIT_SECOND = 60;
export const TIMING_LIMIT_SECOND = 3600;
export const TIMING_ROUND_MINIMUM = 3;

const secondOf = (limit: number, fallback: number) =>
	z.int().min(1).max(limit).default(fallback);

export const ClientTiming = z
	.strictObject({
		heartbeat_period_second: secondOf(
			HEARTBEAT_GRACE_SECOND / TIMING_ROUND_MINIMUM,
			HEARTBEAT_PERIOD_SECOND,
		),
		acquire_period_second: secondOf(TIMING_LIMIT_SECOND, ACQUIRE_PERIOD_SECOND),
		lock_renew_second: secondOf(
			TIMING_LIMIT_SECOND / TIMING_ROUND_MINIMUM,
			CLIENT_LOCK_RENEW_SECOND,
		),
		lock_window_second: secondOf(
			TIMING_LIMIT_SECOND,
			CLIENT_LOCK_WINDOW_SECOND,
		),
		stop_limit_second: secondOf(TIMING_LIMIT_SECOND, CLIENT_STOP_LIMIT_SECOND),
	})
	.refine(
		(timing) =>
			timing.lock_renew_second * TIMING_ROUND_MINIMUM <=
			timing.lock_window_second,
		{ path: ["lock_renew_second"] },
	);
export type ClientTiming = z.infer<typeof ClientTiming>;

const RepositoryAddress = z
	.string()
	.refine(isRepositoryAddress, "malformed_address");

export const ClientConfig = z
	.strictObject({
		version: z.literal(contractVersion),
		directory: OptionText,
		mission: z.strictObject({
			kind: z.enum(MissionKind),
			root: OptionText,
		}),
		llm: Llm,
		platform: PlatformConfig,
		git: ClientGit,
		repository: z.record(RepositoryAddress, RepositoryConfig).optional(),
		worker: z.array(WorkerConfig),
		timing: ClientTiming.prefault({}),
	})
	.check((context) => {
		for (const kind of Object.values(PlatformKind)) {
			const issueList =
				context.value.platform[kind] === undefined
					? []
					: (platformSchema[kind].safeParse(context.value).error?.issues ?? []);
			context.issues.push(
				...issueList.map((issue) => ({
					code: "custom" as const,
					message: issue.message,
					input: context.value,
					path: issue.path,
				})),
			);
		}
	});
export type ClientConfig = z.infer<typeof ClientConfig>;

const isMap = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);

const invalid = (file: string, path: PropertyKey[]): ClientError =>
	new ClientError(ClientErrorCode.configInvalid, {
		detail: { file, path: path.map(String) },
	});

export const ClientLockOwner = z.strictObject({
	token: z.string().min(1),
	pid: z.int().positive(),
	visible_at: z.int(),
});
export type ClientLockOwner = z.infer<typeof ClientLockOwner>;

const Issue = z
	.custom<z.core.$ZodIssue>(
		(value) => typeof value === "object" && value !== null,
	)
	.optional();

export const issuePathOf = (
	issue: z.core.$ZodIssue | undefined,
): PropertyKey[] => {
	const input = z.parse(Issue, issue);
	if (input === undefined) {
		return [];
	}
	return input.code === "unrecognized_keys"
		? [...input.path, ...input.keys.slice(0, 1)]
		: input.path;
};

const JsonTextParams = z.object({
	file: z.string(),
	code: z.enum(ClientErrorCode),
});
export type JsonTextParams = z.infer<typeof JsonTextParams>;

export const parseJsonText = (
	text: string,
	params: JsonTextParams,
): unknown => {
	const input = z.parse(Text, text);
	const place = z.parse(JsonTextParams, params);
	try {
		return JSON.parse(input);
	} catch (cause) {
		throw new ClientError(place.code, {
			cause,
			detail: { file: place.file, ...jsonPlaceOf(input) },
		});
	}
};

export const parseClientConfig = (
	text: string,
	fileName: string,
): ClientConfig => {
	const file = z.parse(Text, fileName);
	const value = parseJsonText(z.parse(Text, text), {
		file,
		code: ClientErrorCode.configInvalid,
	});
	if (!isMap(value)) {
		throw invalid(file, []);
	}
	const forbiddenPath = forbiddenKeyPathListOf(value)[0];
	if (forbiddenPath !== undefined) {
		throw invalid(file, forbiddenPath);
	}
	const parsed = ClientConfig.safeParse(value);
	if (!parsed.success) {
		throw invalid(file, issuePathOf(parsed.error.issues[0]));
	}
	if (Object.keys(parsed.data.platform).length === 0) {
		throw new ClientError(ClientErrorCode.platformMissing, {
			detail: { file },
		});
	}
	return parsed.data;
};
