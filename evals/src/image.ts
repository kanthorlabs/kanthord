import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import {
	defaultImage,
	imageVariable,
} from "@kanthord/contracts/src/v1/agent.ts";
import { ImageKind, ScenarioError, ScenarioErrorCode } from "./contract.ts";
import { lastLineOf, runProgram } from "./program.ts";

export interface ScenarioImage {
	environment: string;
	agent: string;
	verifier: string;
}

export interface BuildParams {
	scenario: string;
	image: ScenarioImage;
	output: string;
	position: string;
}

interface ImageBuild {
	kind: ImageKind;
	tag: string;
	argumentList: string[];
}

const agentContainerFile = resolve(import.meta.dirname, "..", "Containerfile");
const imagePrefix = "kanthord-scenario";
const agentNode = "/kanthord/bin/node";
const containerFile = "Containerfile";

export const imageOf = (name: string): ScenarioImage => ({
	environment: `${imagePrefix}-${name}-${ImageKind.environment}`,
	agent: `${imagePrefix}-${name}-${ImageKind.agent}`,
	verifier: `${imagePrefix}-${name}-${ImageKind.verifier}`,
});

export const agentImageName = (): string =>
	(process.env[imageVariable] ?? "").trim() || defaultImage;

const build = async (image: ImageBuild): Promise<void> => {
	const ran = await runProgram("podman", [
		"build",
		"--quiet",
		"--tag",
		image.tag,
		...image.argumentList,
	]);
	if (ran.status !== 0) {
		throw new ScenarioError(ScenarioErrorCode.imageFailed, {
			detail: { image: image.kind, reason: lastLineOf(ran.stderr) },
		});
	}
};

const requireProgram = async (
	image: string,
	program: string,
): Promise<void> => {
	const ran = await runProgram("podman", [
		"run",
		"--rm",
		"--pull=never",
		"--network",
		"none",
		"--entrypoint",
		program,
		image,
		"--version",
	]);
	if (ran.status !== 0) {
		throw new ScenarioError(ScenarioErrorCode.environmentUnusable, {
			detail: { program: program === agentNode ? "node" : program },
		});
	}
};

export const buildEnvironment = async (params: BuildParams): Promise<void> => {
	const context = join(params.scenario, ImageKind.environment);
	await build({
		kind: ImageKind.environment,
		tag: params.image.environment,
		argumentList: ["--file", join(context, containerFile), context],
	});
	await requireProgram(params.image.environment, "git");
	const empty = join(params.output, "context");
	await mkdir(empty, { recursive: true });
	await build({
		kind: ImageKind.agent,
		tag: params.image.agent,
		argumentList: [
			"--build-arg",
			`ENVIRONMENT=${params.image.environment}`,
			"--build-arg",
			`AGENT=${agentImageName()}`,
			"--file",
			agentContainerFile,
			empty,
		],
	});
	await requireProgram(params.image.agent, agentNode);
};

export const buildVerifier = async (params: BuildParams): Promise<void> => {
	const context = join(params.scenario, ImageKind.verifier);
	await build({
		kind: ImageKind.verifier,
		tag: params.image.verifier,
		argumentList: [
			"--build-arg",
			`ENVIRONMENT=${params.image.environment}`,
			"--build-context",
			`repository=${params.position}`,
			"--file",
			join(context, containerFile),
			context,
		],
	});
};

export const removeImage = async (image: ScenarioImage): Promise<void> => {
	await runProgram("podman", [
		"rmi",
		"--force",
		"--ignore",
		image.verifier,
		image.agent,
		image.environment,
	]);
};
