import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
	imageVariable,
	podman,
	type Run,
	runClient,
	testImage,
	uniqueId,
} from "./agent.ts";
import type { ClientSetup } from "./client-run.ts";

export interface WorkImage {
	plain: string;
	withWork: string;
	otherHead: string;
}

interface ImageFile {
	context: string;
	name: string;
	lineList: string[];
}

export const imageDirectory = "/srv/app";
export const otherImageDirectory = "/srv/other";
export const fileImageDirectory = "/srv/file";
export const insideImageDirectory = `${imageDirectory}/inside`;
export const memoryLimitMegabyte = 512;
export const cpuLimit = 1.5;

export const containerConfigOf = (network: string, path: string) => ({
	platform: {
		container: {
			network,
			image_directory: path,
			memory_limit_megabyte: memoryLimitMegabyte,
			cpu_limit: cpuLimit,
		},
	},
});

const build = async (image: ImageFile): Promise<string> => {
	const file = join(image.context, `${image.name}.Containerfile`);
	writeFileSync(file, `${image.lineList.join("\n")}\n`);
	const result = await podman([
		"build",
		"--tag",
		image.name,
		"--file",
		file,
		image.context,
	]);
	assert.equal(result.status, 0, result.stderr);
	return image.name;
};

const headOf = async (image: string): Promise<string> => {
	const result = await podman([
		"run",
		"--rm",
		"--pull=never",
		"--entrypoint",
		"git",
		image,
		"-C",
		otherImageDirectory,
		"rev-parse",
		"HEAD",
	]);
	assert.equal(result.status, 0, result.stderr);
	return result.stdout.trim();
};

export const buildWorkImage = async (
	setup: ClientSetup,
): Promise<WorkImage> => {
	const context = dirname(setup.remote);
	const name = `kanthord-work-image-${uniqueId()}`;
	const plain = await build({
		context,
		name: `${name}-plain`,
		lineList: [
			`FROM ${testImage}`,
			`LABEL kanthord.e2e=${name}`,
			`COPY seed ${imageDirectory}`,
			`RUN cp -a ${imageDirectory} ${otherImageDirectory} && git -C ${otherImageDirectory} -c user.name=other -c user.email=other@example.invalid commit --quiet --allow-empty --message other && touch ${fileImageDirectory} && mkdir ${insideImageDirectory}`,
		],
	});
	const withWork = await build({
		context,
		name: `${name}-work`,
		lineList: [`FROM ${plain}`, "RUN mkdir /work"],
	});
	return { plain, withWork, otherHead: await headOf(plain) };
};

export const removeWorkImage = async (image: WorkImage): Promise<void> => {
	await podman(["rmi", "--force", image.withWork, image.plain]);
};

export const runOn = (setup: ClientSetup, image: string): Promise<Run> =>
	runClient(["run", "--config", setup.config], {
		env: { [imageVariable]: image },
	});
