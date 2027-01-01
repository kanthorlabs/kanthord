import { z } from "zod";
import { textListSchema, textSchema } from "./schema.ts";

export const workflow = ".github/workflows/check.yml";

export const writeWorkflow = (stepList: string[]) => {
	const checkedStepList = z.parse(textListSchema, stepList);
	return [
		"name: case",
		"on: push",
		"permissions:",
		"  contents: read",
		"jobs:",
		"  case:",
		"    runs-on: ubuntu-24.04",
		"    steps:",
		...checkedStepList,
		"",
	].join("\n");
};

export const listPlace = (output: string) => {
	const checkedOutput = z.parse(textSchema, output);
	return checkedOutput
		.split("\n")
		.filter((line) => line.includes(": ci: "))
		.map((line) => line.split(": ci: ")[0])
		.sort();
};
