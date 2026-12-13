import { writeFileSync } from "node:fs";
import { monitorEventLoopDelay } from "node:perf_hooks";

const nanosecondPerMillisecond = 1_000_000;
const blockFile = process.env.KANTHORD_BLOCK_FILE ?? "";
const histogram = monitorEventLoopDelay({ resolution: 1 });

histogram.enable();
process.on("exit", () => {
	writeFileSync(blockFile, String(histogram.max / nanosecondPerMillisecond));
});
