import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const file = "docs/reference/command.md";

const writeCommand = "node checks/process/reference.ts --write";

const helpText = execFileSync(process.execPath, ["src/command.ts", "--help"], {
	encoding: "utf8",
});

const rendering = [
	"# Command line",
	"",
	`This file is rendered from the help text of \`kanthord\`. Do not write it by hand: run \`${writeCommand}\`.`,
	"",
	"```text",
	helpText.trimEnd(),
	"```",
	"",
].join("\n");

const writeRendering = () => {
	mkdirSync(dirname(file), { recursive: true });
	writeFileSync(file, rendering);
};

const compareRendering = () => {
	if (existsSync(file) && readFileSync(file, "utf8") === rendering) return;
	console.error(
		`${file}: reference: the file is not what the help text of kanthord renders. Write it with: ${writeCommand}`,
	);
	process.exitCode = 1;
};

const run = process.argv.includes("--write")
	? writeRendering
	: compareRendering;
run();
