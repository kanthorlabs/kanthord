import { writeFileSync } from "node:fs";

const microsecondPerMillisecond = 1000;
const sampleMillisecond = 1;
const blockFile = process.env.KANTHORD_BLOCK_FILE ?? "";
const block = {
	last: process.threadCpuUsage(),
	longest: 0,
	isStarted: false,
};

const spentOf = (usage: NodeJS.CpuUsage): number =>
	(usage.user + usage.system) / microsecondPerMillisecond;

const sample = (): void => {
	const now = process.threadCpuUsage();
	const spent = spentOf(now) - spentOf(block.last);
	block.longest = block.isStarted ? Math.max(block.longest, spent) : 0;
	block.isStarted = true;
	block.last = now;
};

setInterval(sample, sampleMillisecond).unref();
process.on("exit", () => {
	sample();
	writeFileSync(blockFile, String(block.longest));
});
