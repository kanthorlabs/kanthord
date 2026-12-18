import { execFileSync } from "node:child_process";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import {
	type AgentProcess,
	endOf,
	podman,
	type Run,
	repository,
	start,
	uniqueId,
} from "./agent.ts";
import { bashStepOf, commitStep } from "./client.ts";
import { baseImage, type ToolStep } from "./sandbox.ts";

export interface Source {
	path: string;
	first: string;
	position: string;
	answer: string;
}

export interface SourceEdit {
	first?: Record<string, string>;
	answer?: Record<string, string>;
}

export interface ScenarioPlace {
	name: string;
	path: string;
	source: Source;
}

export interface ScenarioRun {
	run: Run;
	directory: string;
}

export interface ScenarioRunParams {
	client: string;
	directory: string;
	env?: NodeJS.ProcessEnv;
}

export interface GradeFile {
	version: number;
	scenario: string;
	digest: string;
	task_id: string;
	execution_id: string;
	result: string;
	commit?: string;
	fail_to_pass?: Record<string, string>;
	pass_to_pass?: Record<string, string>;
	started_at?: number;
	ended_at?: number;
	unpublished_change?: Record<string, unknown>;
}

export interface AdmissionFile {
	version: number;
	scenario: string;
	digest: string;
	result: string;
	run: AdmissionRunFile[];
	error?: string;
}

export interface AdmissionRunFile {
	patch: string;
	fail_to_pass: Record<string, string>;
	pass_to_pass: Record<string, string>;
}

export const scenarioCommand = join(repository, "evals", "src", "scenario.ts");
export const admitCommand = join(repository, "evals", "src", "admit.ts");
export const failToPass = ["adds each number", "refuses a text"];
export const passToPass = ["keeps the old sum"];
export const ancestorTag = "v1";
export const laterTag = "v2";
export const laterBranch = "answer";

const gitOptionList = [
	"-c",
	"user.name=kanthord",
	"-c",
	"user.email=kanthord@example.invalid",
	"-c",
	"init.defaultBranch=main",
	"-c",
	"tag.gpgSign=false",
	"-c",
	"commit.gpgSign=false",
];

export const sumText = [
	"export const sum = (first: number, second: number): number =>",
	"\tfirst + second;",
	"",
].join("\n");

export const sumTestText = [
	'import assert from "node:assert/strict";',
	'import { test } from "node:test";',
	'import { sum } from "../src/sum.ts";',
	"",
	'test("keeps the old sum", () => {',
	"\tassert.equal(sum(1, 2), 3);",
	"});",
	"",
].join("\n");

export const sumAllText = [
	"export const sumAll = (list: unknown[]): number => {",
	"\tlet total = 0;",
	"\tfor (const item of list) {",
	'\t\tif (typeof item !== "number") {',
	'\t\t\tthrow new TypeError("not a number");',
	"\t\t}",
	"\t\ttotal += item;",
	"\t}",
	"\treturn total;",
	"};",
	"",
].join("\n");

export const sumAllTestText = [
	'import assert from "node:assert/strict";',
	'import { test } from "node:test";',
	'import { sumAll } from "../src/sum-all.ts";',
	"",
	'test("adds each number", () => {',
	"\tassert.equal(sumAll([1, 2, 3]), 6);",
	"});",
	"",
	'test("refuses a text", () => {',
	'\tassert.throws(() => sumAll([1, "2"]));',
	"});",
	"",
].join("\n");

const reporterText = [
	"export default async function* reporter(source) {",
	"\tconst tests = [];",
	"\tfor await (const event of source) {",
	'\t\tif (event.type === "test:pass" || event.type === "test:fail") {',
	"\t\t\ttests.push({",
	"\t\t\t\tname: event.data.name,",
	'\t\t\t\tstatus: event.type === "test:pass" ? "passed" : "failed",',
	"\t\t\t});",
	"\t\t}",
	"\t}",
	'\tyield JSON.stringify({ results: { tool: { name: "node:test" }, tests } }) + "\\n";',
	"}",
	"",
].join("\n");

const runText = [
	"cd /work || exit 0",
	"if [ -s /change.patch ]; then",
	"\tgit apply --binary /change.patch || exit 0",
	"fi",
	"cp -R /verifier/hidden/. /work/",
	"exec node --test --test-reporter=/verifier/reporter.mjs --test-reporter-destination=/report/ctrf.json test/*.test.ts",
	"",
].join("\n");

const floodByteCount = 600_000_000;

export const floodRunText = [
	"if [ -s /change.patch ]; then",
	`\thead -c ${floodByteCount} /dev/zero`,
	"fi",
	runText,
].join("\n");

export const archiveIgnoredEdit: SourceEdit = {
	first: {
		".gitattributes": "docs/ export-ignore\n",
		"docs/sum.md": "# Sum\n",
	},
	answer: { "docs/sum.md": "# Sum\n\n`sumAll` adds each number of a list.\n" },
};

const verifierContainerText = [
	"ARG ENVIRONMENT",
	"FROM $ENVIRONMENT",
	"COPY --from=repository / /work",
	"COPY hidden /verifier/hidden",
	"COPY reporter.mjs run.sh /verifier/",
	"WORKDIR /work",
	'CMD ["sh", "/verifier/run.sh"]',
	"",
].join("\n");

export const environmentText = [
	`FROM ${baseImage}`,
	"",
	"RUN apt-get update \\",
	"\t&& apt-get install --yes --no-install-recommends git ripgrep ca-certificates \\",
	"\t&& rm -rf /var/lib/apt/lists/*",
	"",
].join("\n");

export const noGitEnvironmentText = `FROM ${baseImage}\n`;

export const keptEnvironmentImage = "kanthord-e2e-environment";

const labelLineOf = (name: string): string => `LABEL kanthord.e2e=${name}`;

const labelledOf = (text: string, name: string): string => {
	const lineList = text.split("\n");
	const fromPosition = lineList.findIndex((line) => line.startsWith("FROM "));
	lineList.splice(fromPosition + 1, 0, labelLineOf(name));
	return lineList.join("\n");
};

const isContainerFile = (path: string): boolean =>
	path.endsWith("Containerfile");

export const keepEnvironmentImage = async (): Promise<void> => {
	const context = mkdtempSync(join(tmpdir(), "kanthord-environment-"));
	const file = join(context, "Containerfile");
	writeFileSync(file, environmentText);
	const built = await podman([
		"build",
		"--quiet",
		"--tag",
		keptEnvironmentImage,
		"--file",
		file,
		context,
	]);
	rmSync(context, { recursive: true, force: true });
	if (built.status !== 0) {
		throw new Error(`the kept environment image failed: ${built.stderr}`);
	}
};

export const taskTextOf = (verification: string[]): string =>
	[
		"---",
		"version: 1",
		"name: Add the sum of a list",
		"label:",
		"  worker: coder",
		"verification:",
		...verification.map((command) => `  - '${command}'`),
		"---",
		"",
		"## Requirement",
		"",
		"`sumAll` of `src/sum-all.ts` adds each number of a list, and refuses a text.",
		"",
		"## Criterion",
		"",
		"`sum` of `src/sum.ts` keeps its behaviour.",
		"",
	].join("\n");

const git = (directory: string, argumentList: string[]): string =>
	execFileSync("git", [...gitOptionList, "-C", directory, ...argumentList], {
		encoding: "utf8",
		env: {
			PATH: process.env.PATH,
			GIT_CONFIG_NOSYSTEM: "1",
			GIT_CONFIG_GLOBAL: "/dev/null",
		},
	});

const writeTree = (directory: string, fileByPath: Record<string, string>) => {
	for (const [path, text] of Object.entries(fileByPath)) {
		mkdirSync(dirname(join(directory, path)), { recursive: true });
		writeFileSync(join(directory, path), text);
	}
};

const commitAll = (directory: string, message: string): string => {
	git(directory, ["add", "-A"]);
	git(directory, ["commit", "--quiet", "--message", message]);
	return git(directory, ["rev-parse", "HEAD"]).trim();
};

export const makeSource = (
	directory: string,
	edit: SourceEdit = {},
): Source => {
	const path = join(directory, "source");
	mkdirSync(path, { recursive: true });
	git(path, ["init", "--quiet"]);
	writeTree(path, {
		"README.md": "# Sum\n",
		"src/sum.ts": sumText,
		"test/sum.test.ts": sumTestText,
		...edit.first,
	});
	const first = commitAll(path, "first");
	git(path, ["tag", "--annotate", ancestorTag, "--message", ancestorTag]);
	writeTree(path, { "README.md": "# Sum\n\nAdds numbers.\n" });
	const position = commitAll(path, "position");
	writeTree(path, { "src/sum-all.ts": sumAllText, ...edit.answer });
	const answer = commitAll(path, "answer");
	git(path, ["tag", laterTag]);
	git(path, ["branch", laterBranch]);
	return { path, first, position, answer };
};

export const diffOf = (source: Source, commit: string): string =>
	git(source.path, ["diff", "--binary", source.position, commit]);

export const scenarioJsonOf = (source: Source): Record<string, unknown> => ({
	version: 1,
	repository: `${pathToFileURL(source.path).href}#${source.position}`,
	fail_to_pass: failToPass,
	pass_to_pass: passToPass,
});

export const writeScenario = (
	directory: string,
	source: Source,
): ScenarioPlace => {
	const name = `fixture-${uniqueId()}`;
	const path = join(directory, name);
	writeTree(path, {
		"scenario.json": `${JSON.stringify(scenarioJsonOf(source), null, "\t")}\n`,
		"task.md": taskTextOf(["node --test"]),
		"environment/Containerfile": `${environmentText}${labelLineOf(name)}\n`,
		"verifier/Containerfile": labelledOf(verifierContainerText, name),
		"verifier/hidden/test/sum-all.test.ts": sumAllTestText,
		"verifier/hidden/test/sum.test.ts": sumTestText,
		"verifier/reporter.mjs": reporterText,
		"verifier/run.sh": runText,
		"reference.patch": diffOf(source, source.answer),
	});
	return { name, path, source };
};

export const editScenario = (
	place: ScenarioPlace,
	fileByPath: Record<string, string>,
): void =>
	writeTree(
		place.path,
		Object.fromEntries(
			Object.entries(fileByPath).map(([path, text]) => [
				path,
				isContainerFile(path) ? labelledOf(text, place.name) : text,
			]),
		),
	);

export const scenarioOf = (
	directory: string,
	edit: SourceEdit = {},
): ScenarioPlace => writeScenario(directory, makeSource(directory, edit));

export const startScenario = (
	place: ScenarioPlace,
	params: ScenarioRunParams,
): AgentProcess =>
	start(
		scenarioCommand,
		[place.path, "--client", params.client, "--directory", params.directory],
		{ env: params.env },
	);

export const runDirectoryOf = (directory: string, name: string): string => {
	const runList = existsSync(directory) ? readdirSync(directory) : [];
	return join(directory, runList[0] ?? "", name);
};

export const runScenario = async (
	place: ScenarioPlace,
	params: ScenarioRunParams,
): Promise<ScenarioRun> => {
	const run = await endOf(startScenario(place, params));
	return { run, directory: runDirectoryOf(params.directory, place.name) };
};

export const runAdmit = async (
	place: ScenarioPlace,
	directory: string,
): Promise<ScenarioRun> => {
	const run = await endOf(
		start(admitCommand, [place.path, "--directory", directory]),
	);
	return { run, directory: runDirectoryOf(directory, place.name) };
};

export const gradeOf = (directory: string): GradeFile =>
	JSON.parse(readFileSync(join(directory, "1", "grade.json"), "utf8"));

export const admissionOf = (directory: string): AdmissionFile =>
	JSON.parse(readFileSync(join(directory, "admission.json"), "utf8"));

export const writeStepOf = (path: string, content: string): ToolStep => ({
	tool: "write",
	input: { path: `/work/${path}`, content },
});

export const referenceStepList: ToolStep[] = [
	writeStepOf("src/sum-all.ts", sumAllText),
	commitStep,
];

export const refCommand =
	"git -C /repository for-each-ref --format='%(refname)'; git -C /repository cat-file --batch-all-objects --batch-check='%(objecttype)' | grep -c commit";

export const refStep: ToolStep = bashStepOf(refCommand);

export const remoteGit = (remote: string, argumentList: string[]): string =>
	git(remote, argumentList);

export class PlainDirectory implements Disposable {
	readonly path = mkdtempSync(join(tmpdir(), "kanthord-scenario-"));

	[Symbol.dispose](): void {
		rmSync(this.path, { recursive: true, force: true });
	}
}
