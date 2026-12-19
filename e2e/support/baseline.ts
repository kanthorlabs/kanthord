import { readFileSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { endOf, type Run, repository, start } from "./agent.ts";

export interface TaskCount {
	name: string;
	passed: number;
	failed: number;
	leftOut?: number;
	digest?: string;
	record?: string;
	isRefused?: boolean;
}

export interface VariantDraft {
	arm: string;
	model: string;
	taskList: TaskCount[];
	range?: RateRange;
}

export interface RateRange {
	low: number;
	high: number;
}

export interface BaselineReportDraft {
	run: string;
	kind: "deepswe" | "directory";
	variantList: VariantDraft[];
}

export interface CheckLine {
	check: string;
	word: string;
	value?: number;
	low?: number;
	high?: number;
}

export interface PublishedCount {
	trial: number;
	passed: number;
}

export interface PublishedFile {
	version: number;
	commit: string;
	release: string;
	level: string;
	scenario: Record<string, Record<string, PublishedCount>>;
}

export interface TrialRow {
	task_name: string;
	model: string;
	reasoning_effort: string | null;
	included_in_score: boolean;
	passed: boolean;
}

export interface SitePage {
	path: string;
	body: string;
	isCut: boolean;
}

export interface CalibrationLine {
	word: string;
	model: string;
	scenario: number;
	pass_rate_high: number;
	published: number;
	trial: number;
	passed: number;
}

interface ScenarioRowParams {
	name: string;
	draft: BaselineReportDraft;
}

export const opus = "anthropic/claude-opus-5-5:high";
export const sonnet = "anthropic/claude-sonnet-5-5:high";
export const sourceArm = "f0-w1";
export const recordArm = "f1-r1-w1";
export const publishedOpus = "claude-opus-4-8";
export const publishedSonnet = "claude-sonnet-4-6";
export const pinCommit = "c".repeat(40);
export const trialPath = "/artifacts/v1.1/trials.json";

const sourceDirectory = join(repository, "evals", "src");
const gateCommand = join(sourceDirectory, "gate.ts");
const calibrateCommand = join(sourceDirectory, "calibrate.ts");
const publishedCommand = join(sourceDirectory, "published.ts");
const scenarioDigest = `sha256:${"a".repeat(64)}`;
const recordDigest = `sha256:${"b".repeat(64)}`;
const cutLength = 1024;

export const runNameOf = (position: number): string =>
	`20261219T10${String(position).padStart(2, "0")}00Z`;

export const digestOf = (character: string): string =>
	`sha256:${character.repeat(64)}`;

export const taskListOf = (count: TaskCount, size: number): TaskCount[] =>
	Array.from({ length: size }, (_, position) => ({
		...count,
		name: `task-${String(position + 1).padStart(2, "0")}`,
	}));

const resultCountOf = (task: TaskCount) => ({
	passed: task.passed,
	failed: task.failed,
	unpublished: 0,
	left_out: task.leftOut ?? 0,
});

const admittedOf = (taskList: TaskCount[]): TaskCount[] =>
	taskList.filter((task) => task.isRefused !== true);

const variantReportOf = (variant: VariantDraft) => {
	const admitted = admittedOf(variant.taskList);
	const passed = admitted.reduce((sum, task) => sum + task.passed, 0);
	const failed = admitted.reduce((sum, task) => sum + task.failed, 0);
	const leftOut = admitted.reduce((sum, task) => sum + (task.leftOut ?? 0), 0);
	const counted = passed + failed;
	const rate = counted === 0 ? undefined : passed / counted;
	return {
		arm: variant.arm,
		model: variant.model,
		revision: ["a".repeat(40)],
		marked: false,
		count: { passed, failed, unpublished: 0, left_out: leftOut },
		...(rate === undefined
			? {}
			: {
					pass_rate: rate,
					pass_rate_low: variant.range?.low ?? Math.max(rate - 0.1, 0),
					pass_rate_high: variant.range?.high ?? Math.min(rate + 0.1, 1),
				}),
		reason: {},
		limit: { time: 0, cost: 0 },
		correction: {
			output: { count: 0, passed: 0 },
			state: { count: 0, passed: 0 },
		},
		signal: 0,
		cost: 0,
	};
};

const scenarioRowOf = (params: ScenarioRowParams) => {
	const entryList = params.draft.variantList.flatMap((variant) =>
		variant.taskList
			.filter((task) => task.name === params.name)
			.map((task) => ({ variant, task })),
	);
	const first = entryList[0]?.task;
	const record = Object.fromEntries(
		entryList
			.filter((entry) => entry.variant.arm === recordArm)
			.map((entry) => [entry.variant.arm, entry.task.record ?? recordDigest]),
	);
	return {
		scenario: params.name,
		digest: first?.digest ?? scenarioDigest,
		admission: first?.isRefused === true ? "refused" : "admitted",
		record,
		variant: entryList.map((entry) => ({
			arm: entry.variant.arm,
			model: entry.variant.model,
			count: resultCountOf(entry.task),
			test: { passed: 0, total: 0 },
		})),
	};
};

export const reportOf = (draft: BaselineReportDraft) => {
	const nameList = [
		...new Set(
			draft.variantList.flatMap((variant) =>
				variant.taskList.map((task) => task.name),
			),
		),
	].sort();
	const isDeepswe = draft.kind === "deepswe";
	const admittedCount = nameList.filter((name) =>
		draft.variantList.some((variant) =>
			admittedOf(variant.taskList).some((task) => task.name === name),
		),
	).length;
	return {
		version: 1,
		run: draft.run,
		set: {
			kind: draft.kind,
			...(isDeepswe ? { commit: pinCommit } : {}),
			scenario: nameList.length,
			admitted: admittedCount,
		},
		variant: draft.variantList.map(variantReportOf),
		ratio: [],
		gain: [],
		agreement: [],
		...(isDeepswe
			? { scenario: nameList.map((name) => scenarioRowOf({ name, draft })) }
			: {}),
	};
};

export const writeReport = (
	directory: string,
	draft: BaselineReportDraft,
): string => {
	const path = join(directory, `${draft.run}.json`);
	writeFileSync(path, `${JSON.stringify(reportOf(draft), null, "\t")}\n`);
	return path;
};

export const writeJson = (path: string, value: unknown): string => {
	writeFileSync(path, `${JSON.stringify(value, null, "\t")}\n`);
	return path;
};

export const runGate = (argumentList: string[]): Promise<Run> =>
	endOf(start(gateCommand, argumentList));

export const runCalibrate = (argumentList: string[]): Promise<Run> =>
	endOf(start(calibrateCommand, argumentList));

export const runPublished = (argumentList: string[]): Promise<Run> =>
	endOf(start(publishedCommand, argumentList));

export const checkLineListOf = (run: Run): CheckLine[] =>
	run.stdout
		.split("\n")
		.filter((line) => line !== "")
		.map((line) => JSON.parse(line));

export const calibrationLineOf = (run: Run): CalibrationLine =>
	JSON.parse(run.stdout.split("\n")[0] ?? "");

export const readJson = (path: string): unknown =>
	JSON.parse(readFileSync(path, "utf8"));

export const trialRowOf = (task: string, row: Partial<TrialRow>): TrialRow => ({
	task_name: task,
	model: publishedOpus,
	reasoning_effort: "high",
	included_in_score: true,
	passed: false,
	...row,
});

export class FakeSite implements AsyncDisposable {
	readonly server: Server;
	readonly pageList: SitePage[] = [];
	readonly requestList: string[] = [];

	constructor() {
		this.server = createServer((request, response) => {
			this.requestList.push(request.url ?? "");
			const page = this.pageList.find((item) => item.path === request.url);
			response.statusCode = page === undefined ? 404 : 200;
			response.setHeader("content-type", "application/json");
			if (page?.isCut === true) {
				response.setHeader("content-length", cutLength);
				response.write(page.body, () => response.destroy());
				return;
			}
			response.end(page?.body ?? "not found");
		});
	}

	async listen(): Promise<string> {
		await new Promise<void>((settle) =>
			this.server.listen(0, "127.0.0.1", settle),
		);
		const address = this.server.address() as AddressInfo;
		return `http://127.0.0.1:${address.port}`;
	}

	serve(path: string, value: unknown): void {
		this.pageList.splice(0, this.pageList.length, {
			path,
			body: typeof value === "string" ? value : JSON.stringify(value),
			isCut: false,
		});
	}

	cut(path: string): void {
		this.pageList.splice(0, this.pageList.length, {
			path,
			body: "{",
			isCut: true,
		});
	}

	async [Symbol.asyncDispose](): Promise<void> {
		await new Promise<void>((settle) => this.server.close(() => settle()));
	}
}

export const closedAddressOf = async (): Promise<string> => {
	await using site = new FakeSite();
	return await site.listen();
};
