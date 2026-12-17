import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { admit } from "./admission.ts";
import type { Admission } from "./contract.ts";
import {
	buildEnvironment,
	buildVerifier,
	imageOf,
	type ScenarioImage,
} from "./image.ts";
import { exportPosition, makeRemote } from "./remote.ts";
import { readScenario, type ScenarioDirectory } from "./scenario-file.ts";

export interface PrepareParams {
	scenario: string;
	directory: string;
}

export interface Prepared {
	scenario: ScenarioDirectory;
	image: ScenarioImage;
	output: string;
	admission: Admission;
}

export const runNameOf = (date: Date): string =>
	date.toISOString().replaceAll(":", "-");

export const prepare = async (params: PrepareParams): Promise<Prepared> => {
	const scenario = await readScenario(params.scenario);
	const output = join(params.directory, scenario.name);
	const image = imageOf(scenario.name);
	const position = join(output, "position");
	const remote = join(output, "remote.git");
	await mkdir(output, { recursive: true });
	const buildParams = { scenario: scenario.path, image, output, position };
	await buildEnvironment(buildParams);
	await makeRemote({
		source: scenario.source,
		position: scenario.position,
		remote,
	});
	await exportPosition({
		remote,
		position: scenario.position,
		directory: position,
	});
	await buildVerifier(buildParams);
	const admission = await admit({ scenario, image, output });
	return { scenario, image, output, admission };
};
