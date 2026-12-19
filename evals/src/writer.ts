import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, posix } from "node:path";
import { MountTarget } from "@kanthord/contracts/src/v1/agent.ts";
import type { ClientConfig } from "@kanthord/contracts/src/v1/client.ts";
import { z } from "zod";
import { revisionOf } from "../../client/src/revision.ts";
import { imageReferencePartOf, ScenarioError } from "./contract.ts";
import { type DeepsweOption, taskFileListOf } from "./deepswe.ts";
import { readDeepsweTask, taskNameOf } from "./deepswe-task.ts";
import { engineOf, requireArchitecture, requireEngineSize } from "./engine.ts";
import {
	FormatError,
	FormatErrorCode,
	WritingRecord,
	WritingResult,
} from "./format-contract.ts";
import { readHistory } from "./history.ts";
import { buildAgent, removeImageList, requirePulled } from "./image.ts";
import { drawSubset } from "./subset.ts";
import { requireReference } from "./writer-check.ts";
import { WRITER_MODEL } from "./writer-prompt.ts";
import {
	type AgentSetting,
	digestOfText,
	type WritingParams,
	write,
} from "./writing.ts";

export interface WriterParams {
	name: string;
	size: number;
	directory: string;
	client: ClientConfig;
	deepswe: DeepsweOption;
}

export interface SummaryTask {
	scenario: string;
	digest: string;
	writing: number;
	cost: number;
}

export interface Summary {
	name: string;
	model: string;
	task: SummaryTask[];
}

interface TaskParams {
	id: string;
	path: string;
	revision: string;
	revisionDirectory: string;
	writer: WriterParams;
}

const recordFile = "task.md";
const writingFile = "writing.json";
const writingDirectory = "writing";
const referenceFile = "solution/solution.patch";
const imagePrefix = "kanthord-format";
const writingLimit = 3;
const costDigitCount = 6;

const readWritingRecord = async (
	directory: string,
): Promise<WritingRecord | undefined> => {
	const text = await readFile(join(directory, writingFile), "utf8").catch(
		() => undefined,
	);
	return text === undefined ? undefined : WritingRecord.parse(JSON.parse(text));
};

const saveWritingRecord = async (
	directory: string,
	record: WritingRecord,
): Promise<void> => {
	await writeFile(
		join(directory, writingFile),
		`${JSON.stringify(WritingRecord.parse(record), null, "\t")}\n`,
	);
};

const requireUnchanged = async (revisionDirectory: string): Promise<void> => {
	const entryList = await readdir(revisionDirectory, {
		withFileTypes: true,
	}).catch(() => []);
	for (const entry of entryList.filter((item) => item.isDirectory())) {
		const directory = join(revisionDirectory, entry.name);
		const record = await readWritingRecord(directory);
		const text = await readFile(join(directory, recordFile), "utf8").catch(
			() => "",
		);
		const isChanged =
			record?.digest !== undefined && digestOfText(text) !== record.digest;
		if (isChanged) {
			throw new FormatError(FormatErrorCode.recordChanged, {
				detail: { scenario: entry.name },
			});
		}
	}
};

const agentSettingOf = (config: ClientConfig, image: string): AgentSetting => {
	const container = config.platform.container;
	const credentialPath = config.llm.credential?.path;
	return {
		image,
		network: container?.network,
		credential:
			container?.credential === undefined || credentialPath === undefined
				? undefined
				: join(
						container.credential,
						posix.relative(MountTarget.credential, credentialPath),
					),
		baseUrl: config.llm.base_url,
		variableList: config.llm.variables,
	};
};

const repositoryRefused = (id: string, error: unknown): unknown =>
	error instanceof ScenarioError
		? new FormatError(FormatErrorCode.repositoryRefused, {
				detail: { scenario: id, code: error.code },
			})
		: error;

const roundedOf = (cost: number): number =>
	Number(cost.toFixed(costDigitCount));

const costOf = (record: WritingRecord): number =>
	roundedOf(
		record.writing.reduce(
			(total, writing) => total + (writing.measurement?.llm?.cost ?? 0),
			0,
		),
	);

interface UntilFrozenParams {
	record: WritingRecord;
	writing: WritingParams;
}

const writeUntilFrozen = async (
	directory: string,
	params: UntilFrozenParams,
): Promise<WritingRecord> => {
	const record = params.record;
	for (let count = 0; count < writingLimit; count += 1) {
		const place = join(
			directory,
			writingDirectory,
			String(record.writing.length + 1),
		);
		const written = await write(place, params.writing);
		record.writing.push(written.writing);
		if (written.text !== undefined) {
			await writeFile(join(directory, recordFile), written.text);
			await saveWritingRecord(directory, {
				...record,
				digest: digestOfText(written.text),
			});
			return { ...record, digest: digestOfText(written.text) };
		}
		await saveWritingRecord(directory, record);
		if (written.writing.error === FormatErrorCode.writingUnchecked) {
			throw written.cause;
		}
	}
	throw new FormatError(FormatErrorCode.recordUnwritten, {
		detail: {
			scenario: record.scenario,
			error: record.writing.at(-1)?.error ?? "",
		},
	});
};

const writeTask = async (
	work: string,
	params: TaskParams,
): Promise<WritingRecord> => {
	const read = await readDeepsweTask(params.path, {
		commit: params.writer.deepswe.commit,
		imageFile: params.writer.deepswe["image-file"],
	});
	const toml = read.toml;
	const environment = toml.environment.docker_image;
	const repository = imageReferencePartOf(environment)?.repository ?? "";
	const agent = `${imagePrefix}-${read.name}-agent`;
	const removalList = [agent, environment, `${repository}@${read.imageDigest}`];
	try {
		const engine = await engineOf();
		requireEngineSize(engine, {
			cpu: toml.environment.cpus,
			memoryMegabyte: toml.environment.memory_mb,
		});
		await requirePulled({
			task: read.name,
			repository,
			digest: read.imageDigest,
			name: environment,
		});
		await requireArchitecture(environment, engine);
		await readHistory({
			image: environment,
			directory: work,
			base: toml.metadata.base_commit_hash,
		}).catch((error: unknown) => {
			throw repositoryRefused(params.id, error);
		});
		await buildAgent({
			environment,
			agent,
			output: work,
			platform: `linux/${engine.architecture}`,
		});
		const directory = join(params.revisionDirectory, params.id);
		const old = await readWritingRecord(directory);
		const record: WritingRecord = {
			version: 1,
			scenario: params.id,
			model: WRITER_MODEL,
			revision: params.revision,
			writing: old?.writing ?? [],
		};
		const writing: WritingParams = {
			id: params.id,
			name: taskNameOf(params.writer.deepswe.commit, params.id),
			statement: read.statement,
			agent: agentSettingOf(params.writer.client, agent),
			check: {
				image: environment,
				reference: join(read.path, referenceFile),
				memoryMegabyte: toml.environment.memory_mb,
				cpu: toml.environment.cpus,
			},
		};
		await requireReference(writing.check);
		return await writeUntilFrozen(directory, { record, writing });
	} finally {
		await removeImageList(removalList);
	}
};

const frozenOf = async (
	revisionDirectory: string,
	id: string,
): Promise<WritingRecord | undefined> => {
	const record = await readWritingRecord(join(revisionDirectory, id));
	return record?.writing.some(
		(writing) => writing.result === WritingResult.frozen,
	)
		? record
		: undefined;
};

const summaryTaskOf = (record: WritingRecord): SummaryTask => ({
	scenario: record.scenario,
	digest: record.digest ?? "",
	writing: record.writing.length,
	cost: costOf(record),
});

export const writeFormat = async (params: WriterParams): Promise<Summary> => {
	const input = z.parse(z.custom<WriterParams>(), params);
	const revisionDirectory = join(input.directory, input.name);
	await requireUnchanged(revisionDirectory);
	const fileList = await taskFileListOf(input.deepswe);
	const idList = drawSubset(fileList, {
		seed: input.deepswe.commit,
		count: input.size,
	});
	const pathById = new Map(
		fileList.map((file) => [file.task.metadata.task_id, file.path]),
	);
	const revision = await revisionOf();
	const summaryList: SummaryTask[] = [];
	for (const id of idList) {
		const frozen = await frozenOf(revisionDirectory, id);
		if (frozen !== undefined) {
			summaryList.push(summaryTaskOf(frozen));
			continue;
		}
		const work = await mkdtemp(join(tmpdir(), "kanthord-format-"));
		const taskParams = {
			id,
			path: pathById.get(id) ?? "",
			revision,
			revisionDirectory,
			writer: input,
		};
		const record = await writeTask(work, taskParams).finally(() =>
			rm(work, { recursive: true, force: true }),
		);
		summaryList.push(summaryTaskOf(record));
	}
	return { name: input.name, model: WRITER_MODEL, task: summaryList };
};
