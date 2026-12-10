import { parentPort } from "node:worker_threads";
import { z } from "zod";

const Request = z.strictObject({
	id: z.int().nonnegative(),
	task: z.enum(["scan", "redact"]),
	textList: z.array(z.string()),
});

const Behaviour = z.tuple([
	z.enum(["wait", "busy"]),
	z.coerce.number().int().positive(),
]);

const microsecondPerMillisecond = 1000;
const waitCell = new Int32Array(new SharedArrayBuffer(4));

const usedTimeOf = (usage: NodeJS.CpuUsage): number =>
	(usage.user + usage.system) / microsecondPerMillisecond;

const compute = (time: number): number => {
	const start = process.threadCpuUsage();
	let count = 0;
	while (usedTimeOf(process.threadCpuUsage(start)) < time) {
		count += 1;
	}
	return count;
};

const spend = (text: string): void => {
	const [mode, time] = Behaviour.parse(text.split(":"));
	if (mode === "wait") {
		Atomics.wait(waitCell, 0, 0, time);
		return;
	}
	compute(time);
};

const answer = (message: unknown): void => {
	const request = Request.parse(message);
	for (const text of request.textList) {
		spend(text);
	}
	parentPort?.postMessage({
		id: request.id,
		result: request.textList.map(() => []),
	});
};

parentPort?.on("message", answer);
