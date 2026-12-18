import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import {
	defaultImage,
	imageVariable,
} from "@kanthord/contracts/src/v1/agent.ts";
import { z } from "zod";
import {
	DeepsweError,
	DeepsweErrorCode,
	ImageKind,
	ScenarioError,
	ScenarioErrorCode,
} from "./contract.ts";
import { lastLineOf, runProgram } from "./program.ts";

export interface ScenarioImage {
	environment: string;
	agent: string;
	verifier: string;
}

export interface AgentBuildParams {
	environment: string;
	agent: string;
	output: string;
	platform?: string;
}

export interface PullParams {
	task: string;
	repository: string;
	digest: string;
	name: string;
}

export interface LayerParams {
	tests: string;
	base: string;
	verifier: string;
	output: string;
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
const layerContainerFile = resolve(
	import.meta.dirname,
	"..",
	"verifier-layer",
	"Containerfile",
);
const contextDirectory = "context";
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

const layerRaceText = "layer not known";

const buildOnce = (image: ImageBuild) =>
	runProgram("podman", [
		"build",
		"--quiet",
		"--tag",
		image.tag,
		...image.argumentList,
	]);

const build = async (image: ImageBuild): Promise<void> => {
	const first = await buildOnce(image);
	const isRaced = first.status !== 0 && first.stderr.includes(layerRaceText);
	const ran = isRaced ? await buildOnce(image) : first;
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
	await buildAgent({
		environment: params.image.environment,
		agent: params.image.agent,
		output: params.output,
	});
};

export const buildAgent = async (params: AgentBuildParams): Promise<void> => {
	const input = z.parse(
		z.object({
			environment: z.string(),
			agent: z.string(),
			output: z.string(),
			platform: z.string().optional(),
		}),
		params,
	);
	await requireProgram(input.environment, "git");
	const empty = join(input.output, contextDirectory);
	await mkdir(empty, { recursive: true });
	await build({
		kind: ImageKind.agent,
		tag: input.agent,
		argumentList: [
			"--pull=never",
			...(input.platform === undefined ? [] : ["--platform", input.platform]),
			"--build-arg",
			`ENVIRONMENT=${input.environment}`,
			"--build-arg",
			`AGENT=${agentImageName()}`,
			"--file",
			agentContainerFile,
			empty,
		],
	});
	await requireProgram(input.agent, agentNode);
};

export const requirePulled = async (params: PullParams): Promise<void> => {
	const input = z.parse(
		z.object({
			task: z.string(),
			repository: z.string(),
			digest: z.string(),
			name: z.string(),
		}),
		params,
	);
	const pinned = `${input.repository}@${input.digest}`;
	const held = await runProgram("podman", ["image", "exists", pinned]);
	const pulled =
		held.status === 0
			? held
			: await runProgram("podman", ["pull", "--quiet", pinned]);
	if (pulled.status !== 0) {
		throw new DeepsweError(DeepsweErrorCode.imageUnavailable, {
			detail: { task: input.task, reason: lastLineOf(pulled.stderr) },
		});
	}
	const tagged = await runProgram("podman", ["tag", pinned, input.name]);
	if (tagged.status !== 0) {
		throw new Error(`podman tag failed: ${lastLineOf(tagged.stderr)}`);
	}
};

export const buildLayer = async (params: LayerParams): Promise<void> => {
	const input = z.parse(
		z.object({
			tests: z.string(),
			base: z.string(),
			verifier: z.string(),
			output: z.string(),
		}),
		params,
	);
	await build({
		kind: ImageKind.verifier,
		tag: input.base,
		argumentList: [
			"--pull=never",
			"--file",
			join(input.tests, "Dockerfile"),
			input.tests,
		],
	});
	const empty = join(input.output, contextDirectory);
	await mkdir(empty, { recursive: true });
	await build({
		kind: ImageKind.verifier,
		tag: input.verifier,
		argumentList: [
			"--pull=never",
			"--build-arg",
			`VERIFIER=${input.base}`,
			"--file",
			layerContainerFile,
			empty,
		],
	});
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

export const removeImageList = async (nameList: string[]): Promise<void> => {
	await runProgram("podman", [
		"rmi",
		"--force",
		"--ignore",
		...z.parse(z.array(z.string()), nameList),
	]);
};
