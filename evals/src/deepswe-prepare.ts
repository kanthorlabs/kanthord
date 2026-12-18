import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { admit } from "./admission.ts";
import { imageReferencePartOf } from "./contract.ts";
import { readDeepsweTask, writeTaskRecord } from "./deepswe-task.ts";
import { engineOf, requireArchitecture, requireEngineSize } from "./engine.ts";
import { imageWorkDirectory, readHistory } from "./history.ts";
import { buildAgent, buildLayer, requirePulled } from "./image.ts";
import type { DeepswePin, Prepared } from "./prepare.ts";
import type { VerifierSetting } from "./verifier.ts";

export interface DeepswePrepareParams {
	path: string;
	directory: string;
	pin: DeepswePin;
}

const imagePrefix = "kanthord-scenario";
const solutionFile = "solution/solution.patch";
const testsDirectory = "tests";

export const prepareDeepswe = async (
	params: DeepswePrepareParams,
): Promise<Prepared> => {
	const input = z.parse(z.custom<DeepswePrepareParams>(), params);
	const read = await readDeepsweTask(input.path, input.pin);
	const toml = read.toml;
	const output = join(input.directory, read.name);
	await mkdir(output, { recursive: true });
	const engine = await engineOf();
	requireEngineSize(engine, {
		cpu: Math.max(toml.environment.cpus, toml.verifier.environment.cpus),
		memoryMegabyte: Math.max(
			toml.environment.memory_mb,
			toml.verifier.environment.memory_mb,
		),
	});
	const environment = toml.environment.docker_image;
	const repository = imageReferencePartOf(environment)?.repository ?? "";
	await requirePulled({
		task: read.name,
		repository,
		digest: read.imageDigest,
		name: environment,
	});
	await requireArchitecture(environment, engine);
	const image = {
		environment,
		agent: `${imagePrefix}-${read.name}-agent`,
		verifier: `${imagePrefix}-${read.name}-verifier`,
	};
	const tests = `${imagePrefix}-${read.name}-tests`;
	await buildAgent({
		environment,
		agent: image.agent,
		output,
		platform: `linux/${engine.architecture}`,
	});
	await buildLayer({
		tests: join(read.path, testsDirectory),
		base: tests,
		verifier: image.verifier,
		output,
	});
	const history = await readHistory({
		image: environment,
		directory: output,
		base: toml.metadata.base_commit_hash,
	});
	const task = await writeTaskRecord(read, {
		commit: input.pin.commit,
		output,
	});
	const setting: VerifierSetting = {
		memoryMegabyte: toml.verifier.environment.memory_mb,
		cpu: toml.verifier.environment.cpus,
		limitSecond: toml.verifier.timeout_sec,
		isRewarded: true,
	};
	const admission = await admit({
		name: read.name,
		digest: read.digest,
		testList: read.testList,
		reference: join(read.path, solutionFile),
		verifier: image.verifier,
		setting,
		output,
		position: history.position,
		image: read.imageDigest,
	});
	return {
		name: read.name,
		digest: read.digest,
		position: history.position,
		task,
		testList: read.testList,
		image,
		removalList: [
			image.verifier,
			tests,
			image.agent,
			environment,
			`${repository}@${read.imageDigest}`,
		],
		source: { source: history.bundle, ref: "HEAD" },
		verifier: setting,
		container: {
			image_directory: imageWorkDirectory,
			memory_limit_megabyte: toml.environment.memory_mb,
			cpu_limit: toml.environment.cpus,
		},
		fixedName: task.name,
		output,
		admission,
	};
};
