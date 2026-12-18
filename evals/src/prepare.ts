import { mkdir, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { admit, requireAdmitted } from "./admission.ts";
import type { Admission, ScenarioTask } from "./contract.ts";
import { invalidTask, taskFile } from "./deepswe.ts";
import { prepareDeepswe } from "./deepswe-prepare.ts";
import {
	buildEnvironment,
	buildVerifier,
	imageOf,
	type ScenarioImage,
} from "./image.ts";
import { exportPosition, makeRemote } from "./remote.ts";
import { readScenario } from "./scenario-file.ts";
import {
	defaultVerifierSetting,
	type TestNameList,
	type VerifierSetting,
} from "./verifier.ts";

export interface DeepswePin {
	commit: string;
	imageFile: string;
}

export interface PrepareParams {
	scenario: string;
	directory: string;
	pin: DeepswePin;
}

export interface RemoteSource {
	source: string;
	ref: string;
}

export interface ContainerSetting {
	image_directory: string;
	memory_limit_megabyte: number;
	cpu_limit: number;
}

export interface Prepared {
	name: string;
	digest: string;
	position: string;
	task: ScenarioTask;
	testList: TestNameList;
	image: ScenarioImage;
	removalList: string[];
	source: RemoteSource;
	verifier: VerifierSetting;
	container: ContainerSetting | undefined;
	fixedName: string | undefined;
	output: string;
	admission: Admission;
}

const scenarioFile = "scenario.json";
const referenceFile = "reference.patch";

export const runNameOf = (date: Date): string =>
	date.toISOString().replaceAll(":", "-");

const isFile = async (path: string): Promise<boolean> => {
	try {
		return (await stat(path)).isFile();
	} catch {
		return false;
	}
};

const prepareScenario = async (params: PrepareParams): Promise<Prepared> => {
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
	const admission = await admit({
		name: scenario.name,
		digest: scenario.digest,
		testList: scenario.scenario,
		reference: join(scenario.path, referenceFile),
		verifier: image.verifier,
		setting: defaultVerifierSetting,
		output,
	});
	return {
		name: scenario.name,
		digest: scenario.digest,
		position: scenario.position,
		task: scenario.task,
		testList: scenario.scenario,
		image,
		removalList: [image.verifier, image.agent, image.environment],
		source: { source: scenario.source, ref: scenario.position },
		verifier: defaultVerifierSetting,
		container: undefined,
		fixedName: undefined,
		output,
		admission,
	};
};

export const prepareRefusable = async (
	params: PrepareParams,
): Promise<Prepared> => {
	const path = resolve(params.scenario);
	const isScenario = await isFile(join(path, scenarioFile));
	const isDeepswe = await isFile(join(path, taskFile));
	if (isScenario === isDeepswe) {
		throw invalidTask({
			file: "",
			path: "",
			reason: isScenario ? "two_forms" : "no_form",
		});
	}
	return isScenario
		? prepareScenario(params)
		: prepareDeepswe({ path, directory: params.directory, pin: params.pin });
};

export const prepare = async (params: PrepareParams): Promise<Prepared> => {
	const prepared = await prepareRefusable(params);
	requireAdmitted(prepared.admission);
	return prepared;
};
