import { spawn } from "node:child_process";
import { join, resolve } from "node:path";
import {
	ContainerError,
	ErrorCode,
	StopInput,
} from "@kanthord/contracts/src/v1/agent.ts";
import { z } from "zod";
import {
	endSession,
	imageName,
	labelKey,
	podman,
	removeContainer,
	unavailable,
} from "./podman.ts";

const repository = resolve(import.meta.dirname, "..", "..");
const containerFile = join(repository, "agent", "Containerfile");
const ignoreFile = join(repository, "agent", "Containerfile.containerignore");

export const buildImage = (): Promise<number> =>
	new Promise((settle, refuse) => {
		const image = imageName();
		const child = spawn(
			"podman",
			[
				"build",
				"--tag",
				image,
				"--file",
				containerFile,
				"--ignorefile",
				ignoreFile,
				repository,
			],
			{ stdio: ["ignore", 2, 2] },
		);
		child.on("error", (error) =>
			refuse(
				new ContainerError(ErrorCode.engineUnavailable, {
					cause: error,
					detail: { reason: "podman is not on the path" },
				}),
			),
		);
		child.on("close", (status) => {
			if (status === 0) {
				settle(0);
				return;
			}
			refuse(new ContainerError(ErrorCode.imageMissing, { detail: { image } }));
		});
	});

export const stopAgent = async (value: StopInput): Promise<number> => {
	const input = z.parse(StopInput, value);
	const result = await podman([
		"ps",
		"--all",
		"--filter",
		`label=${labelKey}=${input.name}`,
		"--format",
		"{{.Names}}",
	]);
	if (result.status !== 0) {
		throw unavailable(result);
	}
	if (!result.stdout.split("\n").includes(input.name)) {
		throw new ContainerError(ErrorCode.nameUnknown, {
			detail: { name: input.name },
		});
	}
	await endSession(input.name);
	await removeContainer(input.name);
	return 0;
};
