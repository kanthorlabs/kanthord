export const workflow = ".github/workflows/check.yml";

export const writeWorkflow = (stepList: string[]) =>
	[
		"name: case",
		"on: push",
		"permissions:",
		"  contents: read",
		"jobs:",
		"  case:",
		"    runs-on: ubuntu-24.04",
		"    steps:",
		...stepList,
		"",
	].join("\n");

export const listPlace = (output: string) =>
	output
		.split("\n")
		.filter((line) => line.includes(": ci: "))
		.map((line) => line.split(": ci: ")[0])
		.sort();
