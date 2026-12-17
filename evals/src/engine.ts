import { z } from "zod";
import { ScenarioError, ScenarioErrorCode } from "./contract.ts";
import { lastLineOf, runProgram } from "./program.ts";

export interface Engine {
	architecture: string;
	cpu: number;
	memoryByte: number;
}

export interface EngineNeed {
	cpu: number;
	memoryMegabyte: number;
}

const byteOfMegabyte = 1024 * 1024;

const PodmanInfo = z.looseObject({
	host: z.looseObject({
		arch: z.string().min(1),
		cpus: z.number().positive(),
		memTotal: z.number().positive(),
	}),
});

export const engineOf = async (): Promise<Engine> => {
	const ran = await runProgram("podman", ["info", "--format", "json"]);
	if (ran.status !== 0) {
		throw new Error(`podman info failed: ${lastLineOf(ran.stderr)}`);
	}
	const info = PodmanInfo.parse(JSON.parse(ran.stdout));
	return {
		architecture: info.host.arch,
		cpu: info.host.cpus,
		memoryByte: info.host.memTotal,
	};
};

const small = (resource: string, detail: Record<string, number>) =>
	new ScenarioError(ScenarioErrorCode.engineSmall, {
		detail: { resource, ...detail },
	});

export const requireEngineSize = (engine: Engine, need: EngineNeed): void => {
	const input = z.parse(
		z.object({ cpu: z.number(), memoryMegabyte: z.number() }),
		need,
	);
	const askedByte = input.memoryMegabyte * byteOfMegabyte;
	if (z.parse(z.custom<Engine>(), engine).memoryByte < askedByte) {
		throw small("memory", { asked: askedByte, engine: engine.memoryByte });
	}
	if (engine.cpu < input.cpu) {
		throw small("cpu", { asked: input.cpu, engine: engine.cpu });
	}
};

export const imageArchitectureOf = async (image: string): Promise<string> => {
	const ran = await runProgram("podman", [
		"image",
		"inspect",
		"--format",
		"{{.Architecture}}",
		z.parse(z.string(), image),
	]);
	return ran.stdout.trim();
};

export const requireArchitecture = async (
	image: string,
	engine: Engine,
): Promise<void> => {
	const architecture = await imageArchitectureOf(z.parse(z.string(), image));
	if (architecture !== z.parse(z.custom<Engine>(), engine).architecture) {
		throw new ScenarioError(ScenarioErrorCode.engineArchitecture, {
			detail: { image: architecture, engine: engine.architecture },
		});
	}
};
