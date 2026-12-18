import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
	type AgentProcess,
	endOf,
	podman,
	type Run,
	repository,
	start,
	testImage,
	uniqueId,
} from "./agent.ts";
import {
	failToPass,
	passToPass,
	runDirectoryOf,
	sumAllTestText,
	sumAllText,
	sumTestText,
	sumText,
} from "./scenario.ts";

export interface HarborEdit {
	memoryMegabyte?: number;
	baseLength?: number;
	base?: string;
	instruction?: string;
	passToPass?: string[];
	appLine?: string[];
	imageLine?: string[];
	architecture?: string;
}

export interface HarborTask {
	id: string;
	path: string;
	root: string;
	commit: string;
	imageFile: string;
	image: string;
	repository: string;
	digest: string;
	position: string;
}

export interface HarborRunParams {
	client?: string;
	directory: string;
	env?: NodeJS.ProcessEnv;
}

export interface HarborRun {
	run: Run;
	directory: string;
}

export const fixtureCommit = "1".repeat(40);
export const ignoredFile = "node_modules/dep/index.js";
export const statement =
	"Add `sumAll` to `src/sum-all.ts`. It adds each number of a list, and refuses a text.";
export const scenarioCommand = join(repository, "evals", "src", "scenario.ts");
export const admitCommand = join(repository, "evals", "src", "admit.ts");
export const fetchCommand = join(repository, "evals", "src", "fetch.ts");
export const drawCommand = join(repository, "evals", "src", "draw.ts");
export const pinCommand = join(repository, "evals", "src", "pin-image.ts");
export const noRewardFile = "no-reward";
export const wrongRewardFile = "wrong-reward";

const gitOptionList = [
	"-c",
	"user.name=kanthord",
	"-c",
	"user.email=kanthord@example.invalid",
	"-c",
	"init.defaultBranch=develop",
	"-c",
	"tag.gpgSign=false",
	"-c",
	"commit.gpgSign=false",
	"-c",
	"core.logAllRefUpdates=false",
];

const reporterText = [
	"export default async function* reporter(source) {",
	"\tconst tests = [];",
	"\tfor await (const event of source) {",
	'\t\tif (event.type === "test:pass" || event.type === "test:fail") {',
	'\t\t\ttests.push({ name: event.data.name, status: event.type === "test:pass" ? "passed" : "failed" });',
	"\t\t}",
	"\t}",
	"\tyield JSON.stringify(tests);",
	"}",
	"",
].join("\n");

const gradeText = [
	'import { existsSync, readFileSync, writeFileSync } from "node:fs";',
	'const config = JSON.parse(readFileSync("/tests/config.json", "utf8"));',
	'const raw = existsSync("/logs/verifier/raw.json") ? JSON.parse(readFileSync("/logs/verifier/raw.json", "utf8")) : [];',
	"const statusByName = new Map(raw.map((item) => [item.name.trim(), item.status]));",
	"const tests = [",
	'\t...config.f2p_node_ids.map((name) => ["[f2p] ", name]),',
	'\t...config.p2p_node_ids.map((name) => ["[p2p] ", name]),',
	'].map(([prefix, name]) => ({ name: prefix + name.trim(), status: statusByName.get(name.trim()) ?? "failed" }));',
	'const passed = tests.every((item) => item.status === "passed") ? 1 : 0;',
	`const reward = existsSync("/app/${wrongRewardFile}") ? 1 - passed : passed;`,
	'writeFileSync("/logs/verifier/ctrf.json", JSON.stringify({ results: { tool: { name: "node:test" }, tests } }));',
	'writeFileSync("/logs/verifier/reward.json", JSON.stringify({ reward }));',
	"",
].join("\n");

const testScriptText = [
	"#!/bin/sh",
	"mkdir -p /logs/verifier",
	"cd /app || exit 6",
	"if [ -s /logs/artifacts/model.patch ]; then",
	'\tgit apply --binary /logs/artifacts/model.patch || { echo \'{"reward": 0, "apply_failed": true}\' > /logs/verifier/reward.json; exit 0; }',
	"fi",
	`[ -f ${noRewardFile} ] && exit 0`,
	"cp -R /tests/hidden/. /app/",
	"node --test --test-reporter=/tests/reporter.mjs --test-reporter-destination=/logs/verifier/raw.json test/*.test.ts",
	"node /tests/grade.mjs",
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

const writeTree = (
	directory: string,
	fileByPath: Record<string, string>,
): void => {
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

interface AppRepository {
	position: string;
	solution: string;
}

const makeApp = (directory: string, appLine: string[]): AppRepository => {
	const app = join(directory, "app");
	mkdirSync(app, { recursive: true });
	git(app, ["init", "--quiet"]);
	writeTree(app, {
		".gitignore": "node_modules/\n",
		"README.md": "# Sum\n",
		"src/sum.ts": sumText,
		"test/sum.test.ts": sumTestText,
	});
	commitAll(app, "first");
	git(app, ["tag", "--annotate", "v1", "--message", "v1"]);
	writeTree(app, { "README.md": "# Sum\n\nAdds numbers.\n" });
	const position = commitAll(app, "position");
	const answer = join(directory, "answer");
	execFileSync("git", ["clone", "--quiet", app, answer]);
	writeTree(answer, { "src/sum-all.ts": sumAllText });
	commitAll(answer, "answer");
	const solution = git(answer, ["diff", "--binary", position, "HEAD"]);
	writeTree(app, { [ignoredFile]: "module.exports = 1;\n" });
	for (const line of appLine) {
		execFileSync("sh", ["-c", line], { cwd: app });
	}
	rmSync(join(app, ".git", "logs"), { recursive: true, force: true });
	return { position, solution };
};

interface FixtureImage {
	context: string;
	name: string;
	edit: HarborEdit;
}

interface TomlParams {
	edit: HarborEdit;
	base: string;
}

export interface ImageFileParams {
	commit: string;
	image: Record<string, string>;
}

const keptFixtureImage = "kanthord-e2e-fixture";

const keepFixtureImage = async (context: string): Promise<void> => {
	const file = join(context, "Containerfile.kept");
	writeFileSync(
		file,
		[
			`FROM ${testImage}`,
			"ENTRYPOINT []",
			"RUN rm -rf /kanthord && mv /usr/local/bin/node /usr/bin/node",
			"",
		].join("\n"),
	);
	const built = await podman([
		"build",
		"--quiet",
		"--tag",
		keptFixtureImage,
		"--file",
		file,
		context,
	]);
	if (built.status !== 0) {
		throw new Error(`the kept fixture image failed: ${built.stderr}`);
	}
};

const buildFixtureImage = async ({
	context,
	name,
	edit,
}: FixtureImage): Promise<string> => {
	const file = join(context, "Containerfile");
	await keepFixtureImage(context);
	const lineList =
		edit.architecture === undefined
			? [
					`FROM ${keptFixtureImage}`,
					`LABEL kanthord.e2e=${name}`,
					"COPY app /app",
					...(edit.imageLine ?? []),
				]
			: [
					"FROM scratch",
					`LABEL kanthord.e2e=${name}`,
					"COPY app/README.md /README.md",
				];
	writeFileSync(file, `${lineList.join("\n")}\n`);
	const platform =
		edit.architecture === undefined
			? []
			: ["--platform", `linux/${edit.architecture}`];
	const built = await podman([
		"build",
		"--quiet",
		...platform,
		"--tag",
		name,
		"--file",
		file,
		context,
	]);
	if (built.status !== 0) {
		throw new Error(`the fixture image failed: ${built.stderr}`);
	}
	const inspected = await podman([
		"image",
		"inspect",
		"--format",
		"{{.Digest}}",
		name,
	]);
	return inspected.stdout.trim();
};

const taskTomlOf = (task: HarborTask, { edit, base }: TomlParams): string =>
	[
		'schema_version = "1.3"',
		"[metadata]",
		`task_id = "${task.id}"`,
		'language = "typescript"',
		`base_commit_hash = "${base}"`,
		"[verifier]",
		"timeout_sec = 600.0",
		"[verifier.environment]",
		"cpus = 1",
		`memory_mb = ${edit.memoryMegabyte ?? 512}`,
		"[agent]",
		"timeout_sec = 10800.0",
		"[environment]",
		`docker_image = "${task.image}"`,
		"cpus = 1",
		`memory_mb = ${edit.memoryMegabyte ?? 512}`,
		"",
	].join("\n");

export const writeImageFile = (
	path: string,
	{ commit, image }: ImageFileParams,
): void => {
	writeFileSync(
		path,
		`${JSON.stringify({ version: 1, commit, image }, null, "\t")}\n`,
	);
};

export const harborTaskOf = async (
	directory: string,
	edit: HarborEdit = {},
): Promise<HarborTask> => {
	const id = `fixture-${uniqueId()}`;
	const base = join(directory, id);
	const root = join(base, "deepswe");
	const path = join(root, fixtureCommit, "tasks", id);
	mkdirSync(path, { recursive: true });
	const app = makeApp(base, edit.appLine ?? []);
	const repositoryName = `localhost/kanthord-harbor-${id}`;
	const image = `${repositoryName}:${id}-v1.1`;
	const digest = await buildFixtureImage({ context: base, name: image, edit });
	const task: HarborTask = {
		id,
		path,
		root,
		commit: fixtureCommit,
		imageFile: join(base, "deepswe-image.json"),
		image,
		repository: repositoryName,
		digest,
		position: app.position,
	};
	const config = {
		base_commit: app.position,
		f2p_node_ids: failToPass,
		p2p_node_ids: edit.passToPass ?? passToPass,
		grade: {},
	};
	writeTree(path, {
		"task.toml": taskTomlOf(task, {
			edit,
			base: edit.base ?? app.position.slice(0, edit.baseLength ?? 40),
		}),
		"instruction.md": edit.instruction ?? `${statement}\n`,
		"environment/Dockerfile": `FROM ${image}\n`,
		"solution/solution.patch": app.solution,
		"solution/solve.sh": "#!/bin/sh\n",
		"tests/Dockerfile": [
			`FROM ${image}`,
			"COPY test.sh /tests/test.sh",
			"COPY config.json /tests/config.json",
			"COPY grade.mjs reporter.mjs /tests/",
			"COPY hidden /tests/hidden",
			"RUN chmod +x /tests/test.sh",
			"RUN printf 'The verifier changed this line.\\n' > /app/README.md",
			"",
		].join("\n"),
		"tests/test.sh": testScriptText,
		"tests/grade.mjs": gradeText,
		"tests/reporter.mjs": reporterText,
		"tests/config.json": `${JSON.stringify(config, null, "\t")}\n`,
		"tests/hidden/test/sum-all.test.ts": sumAllTestText,
		"tests/hidden/test/sum.test.ts": sumTestText,
	});
	writeImageFile(task.imageFile, {
		commit: fixtureCommit,
		image: { [id]: digest },
	});
	return task;
};

export const removeHarborImage = async (task: HarborTask): Promise<void> => {
	await podman(["rmi", "--force", "--ignore", task.image]);
};

export const harborOptionListOf = (task: HarborTask): string[] => [
	"--commit",
	task.commit,
	"--image-file",
	task.imageFile,
];

export const startHarbor = (
	task: HarborTask,
	params: HarborRunParams,
): AgentProcess =>
	start(
		params.client === undefined ? admitCommand : scenarioCommand,
		[
			task.path,
			...(params.client === undefined ? [] : ["--client", params.client]),
			"--directory",
			params.directory,
			...harborOptionListOf(task),
		],
		{ env: params.env },
	);

export const runHarbor = async (
	task: HarborTask,
	params: HarborRunParams,
): Promise<HarborRun> => {
	const run = await endOf(startHarbor(task, params));
	return { run, directory: runDirectoryOf(params.directory, task.id) };
};

export const hasImage = async (name: string): Promise<boolean> =>
	(await podman(["image", "exists", name])).status === 0;

export const engineArchitecture = async (): Promise<string> =>
	(await podman(["info", "--format", "{{.Host.Arch}}"])).stdout.trim();
