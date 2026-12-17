import { z } from "zod";
import {
	isAgentTarget,
	MountList,
	Name,
	NetworkName,
	OptionText,
	RepositoryCopy,
} from "./agent.ts";
import { GitIdentity } from "./git-identity.ts";
import { idOf } from "./id.ts";
import { AbsolutePath } from "./path.ts";

export const ImageDirectory = AbsolutePath.refine(
	(path) => !isAgentTarget(path),
	{
		error: "reserved_directory",
	},
);

export const DirectoryKind = {
	mount: "mount",
	image: "image",
} as const;
export type DirectoryKind = (typeof DirectoryKind)[keyof typeof DirectoryKind];

export const ImageWorkDirectory = z.strictObject({
	kind: z.literal(DirectoryKind.image),
	path: ImageDirectory,
});
export type ImageWorkDirectory = z.infer<typeof ImageWorkDirectory>;

export const ContainerDirectory = z.discriminatedUnion("kind", [
	z.strictObject({ kind: z.literal(DirectoryKind.mount), path: OptionText }),
	ImageWorkDirectory,
]);
export type ContainerDirectory = z.infer<typeof ContainerDirectory>;

export const MEMORY_MINIMUM_MEGABYTE = 6;

export const MemoryLimitMegabyte = z.int().min(MEMORY_MINIMUM_MEGABYTE);

export const CpuLimit = z.number().positive();

export const ContainerPlatformParams = z.strictObject({
	name: Name.optional(),
	directory: ContainerDirectory,
	session: OptionText,
	mounts: MountList,
	network: NetworkName.optional(),
	repository: RepositoryCopy.optional(),
	output: AbsolutePath.optional(),
	git: GitIdentity.optional(),
	worker: idOf("worker").optional(),
	timeLimitSecond: z.int().min(1).optional(),
	memoryLimitMegabyte: MemoryLimitMegabyte.optional(),
	cpuLimit: CpuLimit.optional(),
	credential: AbsolutePath.optional(),
});

export type ContainerPlatformParams = z.infer<typeof ContainerPlatformParams>;
