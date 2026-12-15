import { Worker } from "node:worker_threads";
import {
	SecretError,
	ErrorCode as SecretErrorCode,
	SecretMatch,
} from "@kanthord/contracts/src/v1/secret.ts";
import { z } from "zod";

const isObject = (value: unknown): value is object =>
	typeof value === "object" && value !== null;

const ScanParams = z.object({
	limit: z.number(),
	signal: z.instanceof(AbortSignal).optional(),
	pool: z.custom<ScanPool>(isObject).optional(),
});
export type ScanParams = z.infer<typeof ScanParams>;

type ScanTask = "scan" | "redact";

interface TaskParams extends ScanParams {
	task: ScanTask;
}

interface Job {
	pool: ScanPool;
	id: number;
	task: ScanTask;
	textList: string[];
	limit: number;
	startUsage: Promise<NodeJS.CpuUsage | undefined>;
	settle: (value: unknown) => void;
	fail: (cause: unknown) => void;
}

export interface ScanPool {
	url: URL;
	worker: Worker | undefined;
	running: Job | undefined;
	timer: NodeJS.Timeout | undefined;
	queue: Job[];
	nextId: number;
}

interface Bound {
	pool: ScanPool;
	worker: Worker;
}

const cpuStep = 50;
const microsecondPerMillisecond = 1000;
const scanWorker = new URL("./secret-scan.ts", import.meta.url);

export const scanPoolOf = (url: URL): ScanPool => ({
	url: z.parse(z.instanceof(URL), url),
	worker: undefined,
	running: undefined,
	timer: undefined,
	queue: [],
	nextId: 0,
});

const workerPool = scanPoolOf(scanWorker);

const ScanInput = z.strictObject({
	textList: z.array(z.string()),
	params: z.strictObject({
		task: z.enum(["scan", "redact"]),
		limit: z.int().positive(),
		signal: z.instanceof(AbortSignal).optional(),
	}),
});

const MatchListList = z.array(z.array(SecretMatch));

const TextList = z.array(z.string());

const Reply = z.strictObject({
	id: z.int().nonnegative(),
	result: z.unknown(),
});

const release = (pool: ScanPool): Job | undefined => {
	const job = pool.running;
	clearInterval(pool.timer);
	pool.running = undefined;
	pool.timer = undefined;
	return job;
};

const fault = (bound: Bound, cause: unknown): void => {
	const { pool, worker } = bound;
	if (pool.worker !== worker) {
		return;
	}
	pool.worker = undefined;
	void worker.terminate();
	release(pool)?.fail(cause);
	dispatch(pool);
};

const cancel = (job: Job, cause: unknown): void => {
	const { pool } = job;
	if (pool.running === job && pool.worker !== undefined) {
		fault({ pool, worker: pool.worker }, cause);
		return;
	}
	const at = pool.queue.indexOf(job);
	if (at === -1) {
		return;
	}
	pool.queue.splice(at, 1);
	job.fail(cause);
};

const receive = (bound: Bound, message: unknown): void => {
	const { pool, worker } = bound;
	const reply = Reply.safeParse(message);
	const job = pool.running;
	if (
		pool.worker === worker &&
		reply.success &&
		job !== undefined &&
		reply.data.id === job.id
	) {
		release(pool);
		job.settle(reply.data.result);
		dispatch(pool);
		return;
	}
	fault(bound, reply.error);
};

const workerOf = (pool: ScanPool): Worker => {
	if (pool.worker !== undefined) {
		return pool.worker;
	}
	const worker = new Worker(pool.url);
	const bound: Bound = { pool, worker };
	worker.on("message", (message) => receive(bound, message));
	worker.on("error", (cause) => fault(bound, cause));
	worker.on("exit", (code) => fault(bound, code));
	pool.worker = worker;
	return worker;
};

const usedTimeOf = (usage: NodeJS.CpuUsage): number =>
	(usage.user + usage.system) / microsecondPerMillisecond;

const checkCpu = async (job: Job, worker: Worker): Promise<void> => {
	const startUsage = await job.startUsage;
	const usage = await worker.cpuUsage(startUsage).catch(() => undefined);
	if (
		job.pool.running !== job ||
		usage === undefined ||
		usedTimeOf(usage) <= job.limit
	) {
		return;
	}
	cancel(job, new SecretError(SecretErrorCode.scanFailed));
};

const dispatch = (pool: ScanPool): void => {
	if (pool.running !== undefined) {
		return;
	}
	const job = pool.queue.shift();
	if (job === undefined) {
		pool.worker?.unref();
		return;
	}
	const worker = workerOf(pool);
	pool.running = job;
	job.startUsage = worker.cpuUsage().catch(() => undefined);
	pool.timer = setInterval(
		() => void checkCpu(job, worker),
		Math.min(cpuStep, job.limit),
	);
	worker.ref();
	worker.postMessage({ id: job.id, task: job.task, textList: job.textList });
};

const runWorker = async (
	textList: string[],
	params: TaskParams,
): Promise<unknown> => {
	const pool = params.pool ?? workerPool;
	const input = ScanInput.parse({
		textList,
		params: { task: params.task, limit: params.limit, signal: params.signal },
	});
	const signal = input.params.signal ?? new AbortController().signal;
	if (signal.aborted) {
		throw new SecretError(SecretErrorCode.scanFailed);
	}
	pool.nextId += 1;
	const done = new AbortController();
	const reply = new Promise((settle, fail) => {
		const job: Job = {
			pool,
			id: pool.nextId,
			task: input.params.task,
			textList: input.textList,
			limit: input.params.limit,
			startUsage: Promise.resolve(undefined),
			settle,
			fail,
		};
		signal.addEventListener("abort", () => cancel(job, signal.reason), {
			once: true,
			signal: done.signal,
		});
		pool.queue.push(job);
	});
	dispatch(pool);
	try {
		return await reply;
	} catch (cause) {
		throw new SecretError(SecretErrorCode.scanFailed, { cause });
	} finally {
		done.abort();
	}
};

export const scanSecretList = async (
	textList: string[],
	params: ScanParams,
): Promise<SecretMatch[][]> => {
	const input = z.parse(TextList, textList);
	z.parse(ScanParams, params);
	return MatchListList.parse(
		await runWorker(input, { ...params, task: "scan" }),
	);
};

export const redactSecretList = async (
	textList: string[],
	params: ScanParams,
): Promise<string[]> => {
	const input = z.parse(TextList, textList);
	z.parse(ScanParams, params);
	return TextList.parse(await runWorker(input, { ...params, task: "redact" }));
};

export const scanSecret = async (
	text: string,
	params: ScanParams,
): Promise<SecretMatch[]> => {
	const input = z.parse(z.string(), text);
	z.parse(ScanParams, params);
	return (await scanSecretList([input], params))[0] ?? [];
};
