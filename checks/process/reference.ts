import { execFile } from "node:child_process";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { promisify } from "node:util";

const file = "docs/reference/command.md";

const writeCommand = "node checks/process/reference.ts --write";

const startProgram = promisify(execFile);

const { stdout: helpText, stderr: helpError } = await startProgram(
	process.execPath,
	["src/command.ts", "--help"],
);
process.stderr.write(helpError);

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

const hasPath = (path: string) =>
	access(path).then(
		() => true,
		() => false,
	);

const writeRendering = async () => {
	await mkdir(dirname(file), { recursive: true });
	await writeFile(file, rendering);
};

const compareRendering = async () => {
	if ((await hasPath(file)) && (await readFile(file, "utf8")) === rendering) {
		return;
	}
	console.error(
		`${file}: reference: the file is not what the help text of kanthord renders. Write it with: ${writeCommand}`,
	);
	process.exitCode = 1;
};

const run = process.argv.includes("--write")
	? writeRendering
	: compareRendering;
await run();
