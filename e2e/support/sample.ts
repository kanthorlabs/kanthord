import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { writeText } from "./home.ts";
import { runProgram } from "./process/run.ts";
import { textListSchema, textSchema } from "./schema.ts";

type Sample = { text: string; temporary: string };

const sampleSchema = z.object({ text: textSchema, temporary: textSchema });

export const locateReport = (folder: string) => {
	const checkedFolder = z.parse(textSchema, folder);
	return join(checkedFolder, "report.json");
};

export const readReport = async (folder: string) => {
	const checkedFolder = z.parse(textSchema, folder);
	const text = await readFile(locateReport(checkedFolder), "utf8");
	return z.parse(textListSchema, JSON.parse(text));
};

export const runSample = async (folder: string, sample: Sample) => {
	const checkedFolder = z.parse(textSchema, folder);
	const checkedSample = z.parse(sampleSchema, sample);
	const file = join(checkedFolder, "sample.test.mjs");
	await writeText(file, checkedSample.text);
	return runProgram(process.execPath, ["--test", file], {
		cwd: checkedFolder,
		environment: {
			...process.env,
			NODE_TEST_CONTEXT: undefined,
			NODE_OPTIONS: undefined,
			TMPDIR: checkedSample.temporary,
		},
	});
};
