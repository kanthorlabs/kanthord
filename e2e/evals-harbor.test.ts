import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
	existsSync,
	mkdirSync,
	readFileSync,
	renameSync,
	writeFileSync,
} from "node:fs";
import { createServer, type Server } from "node:http";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { pathToFileURL } from "node:url";
import { buildImage, podman, type Run, start } from "./support/agent.ts";
import {
	bashStepOf,
	commitStep,
	configOf,
	doneStep,
	outputStep,
	runtimeOf,
	validate,
} from "./support/client.ts";
import { toolResultTextOf } from "./support/client-run.ts";
import {
	drawCommand,
	engineArchitecture,
	fetchCommand,
	fixtureCommit,
	type HarborEdit,
	type HarborTask,
	harborTaskOf,
	hasImage,
	ignoredFile,
	noRewardFile,
	pinCommand,
	runHarbor,
	statement,
	writeImageFile,
	wrongRewardFile,
} from "./support/harbor.ts";
import {
	type HeldSandbox,
	keepFailedSandbox,
	type Step,
	sandboxOf,
} from "./support/sandbox.ts";
import {
	admissionOf,
	failToPass,
	gradeOf,
	PlainDirectory,
	passToPass,
	referenceStepList,
	writeStepOf,
} from "./support/scenario.ts";
import { partListOf, requestListOf } from "./support/transcript.ts";

interface RefusalCase {
	name: string;
	task: HarborTask;
	code: string;
}

interface DrawTask {
	id: string;
	language: string;
}

interface PrefixedMap {
	prefix: string;
	nameList: string[];
	result: string;
}

interface TaskListParams {
	taskList: DrawTask[];
	imagePrefix: string;
}

interface FetchParams {
	address: string;
	commit: string;
	root: string;
}

interface DrawParams {
	count: number;
	commit: string;
	root: string;
}

interface PinParams {
	root: string;
	imageFile: string;
}

const completedStatus = 3;
const probeCommand = `pwd -P && ls ${ignoredFile}`;
const imageKindList = ["agent", "verifier", "tests"];
const madeTaskList: HarborTask[] = [];
const criterionSentence = "The requirement is met.";
const underlinedHeading = "#sum-all stays one file\n===\n";

const madeTaskOf = async (
	directory: string,
	edit: HarborEdit = {},
): Promise<HarborTask> => {
	const task = await harborTaskOf(directory, edit);
	madeTaskList.push(task);
	return task;
};

const removeMadeImage = async (): Promise<void> => {
	const nameList = madeTaskList
		.splice(0)
		.flatMap((task) => [
			...imageKindList.map((kind) => `kanthord-scenario-${task.id}-${kind}`),
			task.image,
		]);
	if (nameList.length > 0) {
		await podman(["rmi", "--force", "--ignore", ...nameList]);
	}
};

const clientFileOf = (sandbox: HeldSandbox): string => {
	const file = join(sandbox.directory, "client.json");
	writeFileSync(
		file,
		configOf({ network: sandbox.network, fake: sandbox.fake }),
	);
	return file;
};

const executeTask = async (sandbox: HeldSandbox, task: HarborTask) =>
	runHarbor(task, {
		client: clientFileOf(sandbox),
		directory: join(sandbox.directory, "evals", task.id),
	});

const errorLineOf = (run: Run): string =>
	run.stderr.split("\n").find((line) => line.startsWith("error.")) ?? "";

const prefixedMapOf = ({
	prefix,
	nameList,
	result,
}: PrefixedMap): Record<string, string> =>
	Object.fromEntries(
		nameList.map((name) => [`${prefix}${name.trim()}`, result]),
	);

const firstPromptOf = (sandbox: HeldSandbox): string =>
	partListOf(requestListOf(sandbox)[0])
		.map((part) => part.text)
		.join("\n");

const runCommand = (file: string, argumentList: string[]): Promise<Run> =>
	start(file, argumentList).result;

const gitIn = (directory: string, argumentList: string[]): string =>
	execFileSync(
		"git",
		[
			"-c",
			"user.name=kanthord",
			"-c",
			"user.email=kanthord@example.invalid",
			"-c",
			"init.defaultBranch=main",
			"-C",
			directory,
			...argumentList,
		],
		{ encoding: "utf8" },
	);

const drawTomlOf = (task: DrawTask, imagePrefix: string): string =>
	[
		"[metadata]",
		`task_id = "${task.id}"`,
		`language = "${task.language}"`,
		`base_commit_hash = "${"a".repeat(40)}"`,
		"[verifier]",
		"timeout_sec = 1800.0",
		"[verifier.environment]",
		"cpus = 2",
		"memory_mb = 8192",
		"[environment]",
		`docker_image = "${imagePrefix}${task.id}-v1.1"`,
		"cpus = 2",
		"memory_mb = 8192",
		"",
	].join("\n");

const writeTaskList = (
	directory: string,
	{ taskList, imagePrefix }: TaskListParams,
): void => {
	for (const task of taskList) {
		const path = join(directory, "tasks", task.id);
		mkdirSync(path, { recursive: true });
		writeFileSync(join(path, "task.toml"), drawTomlOf(task, imagePrefix));
	}
	writeFileSync(join(directory, "tasks", "manifest.json"), "{}\n");
};

const lineListOf = (text: string): string[] =>
	text.split("\n").filter((line) => line !== "");

const portOf = (server: Server): number => {
	const address = server.address();
	return typeof address === "object" && address !== null ? address.port : 0;
};

const fetchOf = (params: FetchParams): Promise<Run> =>
	runCommand(fetchCommand, [
		"--address",
		params.address,
		"--commit",
		params.commit,
		"--root",
		params.root,
	]);

const drawOf = async (params: DrawParams): Promise<string[]> => {
	const run = await runCommand(drawCommand, [
		String(params.count),
		"--commit",
		params.commit,
		"--root",
		params.root,
	]);
	assert.equal(run.status, 0, run.stderr);
	return lineListOf(run.stdout);
};

const pinOf = (params: PinParams): Promise<Run> =>
	runCommand(pinCommand, [
		"--commit",
		fixtureCommit,
		"--root",
		params.root,
		"--image-file",
		params.imageFile,
	]);

const digestOfTag = (tag: string): string =>
	`sha256:${Buffer.from(tag).toString("hex").padEnd(64, "0").slice(0, 64)}`;

const fakeRegistryOf = (knownTagList: string[]): Promise<Server> =>
	new Promise((settle) => {
		const server = createServer((request, response) => {
			const url = new URL(request.url ?? "/", "http://127.0.0.1");
			const port = portOf(server);
			if (url.pathname === "/token") {
				response.writeHead(200, { "content-type": "application/json" });
				response.end(JSON.stringify({ token: "fake-token" }));
				return;
			}
			if (request.headers.authorization !== "Bearer fake-token") {
				response.writeHead(401, {
					"www-authenticate": `Bearer realm="http://127.0.0.1:${port}/token",service="fake",scope="aws"`,
				});
				response.end();
				return;
			}
			const tag = url.pathname.split("/manifests/")[1] ?? "";
			const isKnown =
				request.method === "HEAD" &&
				url.pathname.startsWith("/v2/fixture/swe/manifests/") &&
				knownTagList.includes(tag);
			response.writeHead(
				isKnown ? 200 : 404,
				isKnown ? { "docker-content-digest": digestOfTag(tag) } : {},
			);
			response.end();
		});
		server.listen(0, "127.0.0.1", () => settle(server));
	});

const referenceScript: Step[] = [...referenceStepList, outputStep, doneStep];

describe("evals: a task of DeepSWE", () => {
	before(buildImage);
	after(removeMadeImage);
	keepFailedSandbox();

	test("happy case: a script that commits the reference change works in /app of the image, is admitted, completes and passes, and the clean-up leaves no image of the task", async () => {
		await using sandbox = await sandboxOf([
			bashStepOf(probeCommand),
			...referenceScript,
		]);
		const task = await madeTaskOf(sandbox.directory);
		const { run, directory } = await executeTask(sandbox, task);
		assert.equal(run.status, 0, run.stderr);
		const admission = admissionOf(directory);
		assert.equal(admission.result, "admitted");
		assert.equal(admission.run.length, 6);
		assert.equal(admission.scenario, task.id);
		assert.deepEqual(
			[
				(admission as unknown as Record<string, string>).position,
				(admission as unknown as Record<string, string>).image,
			],
			[task.position, task.digest],
		);
		assert.deepEqual(lineListOf(toolResultTextOf(sandbox, probeCommand)), [
			"/app",
			ignoredFile,
		]);
		const prompt = firstPromptOf(sandbox);
		assert.ok(prompt.includes(statement), prompt);
		assert.ok(prompt.includes(criterionSentence), prompt);
		assert.ok(!prompt.includes(task.id), prompt);
		const grade = gradeOf(directory);
		assert.equal(grade.result, "passed");
		assert.equal(grade.scenario, task.id);
		assert.deepEqual(
			grade.fail_to_pass,
			prefixedMapOf({
				prefix: "[f2p] ",
				nameList: failToPass,
				result: "passed",
			}),
		);
		assert.deepEqual(
			grade.pass_to_pass,
			prefixedMapOf({
				prefix: "[p2p] ",
				nameList: passToPass,
				result: "passed",
			}),
		);
		const root = join(directory, "1", "root");
		assert.equal(runtimeOf(root, grade.task_id).status, completedStatus);
		await validate(root);
		assert.ok(existsSync(join(directory, "position.bundle")));
		assert.ok(existsSync(join(directory, "1", "change.bundle")));
		assert.equal(existsSync(join(directory, "1", "remote.git")), false);
		assert.equal(
			existsSync(join(directory, "1", "client", "repository")),
			false,
		);
		for (const name of [
			task.image,
			`${task.repository}@${task.digest}`,
			...imageKindList.map((kind) => `kanthord-scenario-${task.id}-${kind}`),
		]) {
			assert.equal(await hasImage(name), false, name);
		}
	});

	test("edge case: the fetch takes one commit and refuses any other state of its directory", async () => {
		using place = new PlainDirectory();
		const source = join(place.path, "source");
		mkdirSync(join(source, "tasks"), { recursive: true });
		gitIn(source, ["init", "--quiet"]);
		writeFileSync(join(source, "tasks", "README.md"), "# Tasks\n");
		gitIn(source, ["add", "-A"]);
		gitIn(source, ["commit", "--quiet", "--message", "first"]);
		const commit = gitIn(source, ["rev-parse", "HEAD"]).trim();
		const address = pathToFileURL(source).href;
		const root = join(place.path, "deepswe");
		const first = await fetchOf({ address, root, commit });
		assert.equal(first.status, 0, first.stderr);
		const fetched = join(root, commit);
		assert.equal(gitIn(fetched, ["rev-parse", "HEAD"]).trim(), commit);
		assert.equal(gitIn(fetched, ["status", "--porcelain"]), "");
		renameSync(source, `${source}-gone`);
		const again = await fetchOf({ address, root, commit });
		assert.equal(again.status, 0, again.stderr);
		renameSync(`${source}-gone`, source);
		writeFileSync(join(fetched, "tasks", "README.md"), "# Changed\n");
		const changed = await fetchOf({ address, root, commit });
		assert.equal(changed.status, 1);
		assert.ok(
			errorLineOf(changed).startsWith("error.deepswe.directory.changed"),
			changed.stderr,
		);
		const otherRoot = join(place.path, "other");
		mkdirSync(join(otherRoot, commit), { recursive: true });
		gitIn(join(otherRoot, commit), ["init", "--quiet"]);
		gitIn(join(otherRoot, commit), [
			"commit",
			"--quiet",
			"--allow-empty",
			"--message",
			"other",
		]);
		const moved = await fetchOf({ address, root: otherRoot, commit });
		assert.equal(moved.status, 1);
		assert.ok(
			errorLineOf(moved).startsWith("error.deepswe.directory.changed"),
			moved.stderr,
		);
		const missing = await fetchOf({
			address,
			root: join(place.path, "missing"),
			commit: "2".repeat(40),
		});
		assert.equal(missing.status, 1);
		assert.ok(
			errorLineOf(missing).startsWith("error.deepswe.fetch.failed"),
			missing.stderr,
		);
		for (const name of ["HEAD", commit.slice(0, 7), "--upload-pack=false"]) {
			const namedRoot = join(place.path, "named");
			const named = await runCommand(fetchCommand, [
				"--address",
				address,
				"--root",
				namedRoot,
				`--commit=${name}`,
			]);
			assert.equal(named.status, 2, `${name}: ${named.stderr}`);
			assert.equal(existsSync(namedRoot), false, name);
		}
	});

	test("edge case: a task that breaks a rule of its image, its repository, its engine or its form is refused before any verifier runs", async () => {
		using place = new PlainDirectory();
		const engine = await engineArchitecture();
		const plain = await madeTaskOf(place.path);
		const refusalList: RefusalCase[] = [
			{
				name: "branch after the position",
				task: await madeTaskOf(place.path, {
					appLine: [
						"git -c user.name=a -c user.email=a@example.invalid commit-tree -p HEAD -m later 'HEAD^{tree}' | xargs git update-ref refs/heads/later",
					],
				}),
				code: 'error.scenario.image.repository {"reason":"ref"',
			},
			{
				name: "unreachable object",
				task: await madeTaskOf(place.path, {
					appLine: ["echo extra | git hash-object -w --stdin > /dev/null"],
				}),
				code: 'error.scenario.image.repository {"reason":"unreachable"',
			},
			{
				name: "changed file",
				task: await madeTaskOf(place.path, {
					appLine: ["echo change >> README.md"],
				}),
				code: 'error.scenario.image.repository {"reason":"change"',
			},
			{
				name: "base commit",
				task: await madeTaskOf(place.path, { base: "0".repeat(7) }),
				code: "error.scenario.position.mismatch",
			},
			{
				name: "memory",
				task: await madeTaskOf(place.path, { memoryMegabyte: 100_000_000 }),
				code: 'error.scenario.engine.small {"resource":"memory"',
			},
			{
				name: "architecture",
				task: await madeTaskOf(place.path, {
					architecture: engine === "amd64" ? "arm64" : "amd64",
				}),
				code: "error.scenario.engine.architecture",
			},
		];
		for (const item of refusalList) {
			const { run, directory } = await runHarbor(item.task, {
				directory: join(place.path, "evals", item.task.id),
			});
			assert.equal(run.status, 1, `${item.name}: ${run.stderr}`);
			assert.ok(
				errorLineOf(run).startsWith(item.code),
				`${item.name}: ${run.stderr}`,
			);
			assert.equal(existsSync(join(directory, "admission")), false, item.name);
		}
		const imageCaseList = [
			{
				image: { [plain.id]: `sha256:${"0".repeat(64)}` },
				code: "error.deepswe.image.unavailable",
			},
			{ image: {}, code: "error.deepswe.image.unlisted" },
		];
		for (const item of imageCaseList) {
			writeImageFile(plain.imageFile, {
				commit: fixtureCommit,
				image: item.image,
			});
			const { run } = await runHarbor(plain, {
				directory: join(place.path, "evals", `${plain.id}-image`),
			});
			assert.equal(run.status, 1, run.stderr);
			assert.ok(errorLineOf(run).startsWith(item.code), run.stderr);
		}
		writeImageFile(plain.imageFile, {
			commit: "3".repeat(40),
			image: {
				[plain.id]: plain.digest,
			},
		});
		const stale = await runHarbor(plain, {
			directory: join(place.path, "evals", `${plain.id}-stale`),
		});
		assert.ok(
			errorLineOf(stale.run).startsWith("error.deepswe.image.stale"),
			stale.run.stderr,
		);
		writeImageFile(plain.imageFile, {
			commit: fixtureCommit,
			image: {
				[plain.id]: plain.digest,
			},
		});
		writeFileSync(join(plain.path, "scenario.json"), "{}\n");
		const both = await runHarbor(plain, {
			directory: join(place.path, "evals", `${plain.id}-both`),
		});
		assert.equal(both.run.status, 1);
		assert.ok(
			errorLineOf(both.run).startsWith("error.deepswe.task.invalid"),
			both.run.stderr,
		);
	});

	test("edge case: the reader moves each heading of a statement two levels down, leaves an underlined heading as it is, refuses a statement that it cannot read back, admits a short base commit and trims a test name", async () => {
		await using sandbox = await sandboxOf(referenceScript);
		const task = await madeTaskOf(sandbox.directory, {
			baseLength: 7,
			passToPass: ["keeps the old sum "],
			instruction: `# Sum of a list\n\n${statement}\n\n## Scope\n\nOnly \`src/sum-all.ts\`.\n\n${underlinedHeading}\nNo other file.\n`,
		});
		const instruction = readFileSync(join(task.path, "instruction.md"), "utf8");
		writeFileSync(
			join(task.path, "instruction.md"),
			`${statement}\n\nScope\n-----\n\nOnly one file.\n`,
		);
		const underlined = await runHarbor(task, {
			directory: join(sandbox.directory, "evals", `${task.id}-underlined`),
		});
		assert.equal(underlined.run.status, 1);
		assert.ok(
			errorLineOf(underlined.run).startsWith(
				"error.scenario.requirement.changed",
			),
			underlined.run.stderr,
		);
		writeFileSync(join(task.path, "instruction.md"), instruction);
		const { run, directory } = await executeTask(sandbox, task);
		assert.equal(run.status, 0, run.stderr);
		const prompt = firstPromptOf(sandbox);
		assert.ok(prompt.includes("### Sum of a list\n"), prompt);
		assert.ok(prompt.includes("#### Scope\n"), prompt);
		assert.ok(prompt.includes(`\n${underlinedHeading}`), prompt);
		const grade = gradeOf(directory);
		assert.equal(grade.result, "passed");
		assert.deepEqual(Object.keys(grade.pass_to_pass ?? {}), [
			"[p2p] keeps the old sum",
		]);
	});

	test("edge case: a verifier that writes no reward or a reward that disagrees gives the grade left_out with its error, and the clean-up runs, and a change that does not apply fails", async () => {
		const caseList = [
			{
				name: noRewardFile,
				step: writeStepOf(noRewardFile, "x\n"),
				code: "error.grade.reward.missing",
			},
			{
				name: wrongRewardFile,
				step: writeStepOf(wrongRewardFile, "x\n"),
				code: "error.grade.reward.mismatch",
			},
		];
		for (const item of caseList) {
			await using sandbox = await sandboxOf([item.step, ...referenceScript]);
			const task = await madeTaskOf(sandbox.directory);
			const { run, directory } = await executeTask(sandbox, task);
			assert.equal(run.status, 0, `${item.name}: ${run.stderr}`);
			const grade = gradeOf(directory);
			assert.deepEqual(
				[grade.result, (grade as unknown as Record<string, string>).error],
				["left_out", item.code],
				item.name,
			);
			assert.equal(grade.fail_to_pass, undefined, item.name);
			assert.ok(existsSync(join(directory, "1", "change.bundle")), item.name);
			assert.equal(
				existsSync(join(directory, "1", "remote.git")),
				false,
				item.name,
			);
			assert.equal(
				existsSync(join(directory, "1", "client", "repository")),
				false,
				item.name,
			);
		}
		await using sandbox = await sandboxOf([
			writeStepOf("README.md", "# Sum\n\nAdds numbers of a list.\n"),
			commitStep,
			outputStep,
			doneStep,
		]);
		const task = await madeTaskOf(sandbox.directory);
		const { run, directory } = await executeTask(sandbox, task);
		assert.equal(run.status, 0, run.stderr);
		const grade = gradeOf(directory);
		assert.equal(grade.result, "failed");
		assert.deepEqual(
			grade.fail_to_pass,
			prefixedMapOf({
				prefix: "[f2p] ",
				nameList: failToPass,
				result: "failed",
			}),
		);
	});

	test("edge case: the draw keeps its order, so the first n tasks are inside the first n + 1, and each language has its share", async () => {
		using place = new PlainDirectory();
		const languageList = [
			...Array<string>(6).fill("go"),
			...Array<string>(4).fill("python"),
			...Array<string>(2).fill("typescript"),
		];
		const taskList = languageList.map((language, position) => ({
			id: `${language}-task-${position}`,
			language,
		}));
		const otherCommit = "4".repeat(40);
		for (const commit of [fixtureCommit, otherCommit]) {
			writeTaskList(join(place.path, commit), {
				taskList,
				imagePrefix: "example.invalid/swe:",
			});
		}
		const whole = await drawOf({
			count: 12,
			commit: fixtureCommit,
			root: place.path,
		});
		assert.deepEqual([...whole].sort(), taskList.map((task) => task.id).sort());
		for (const count of [1, 5, 6, 11]) {
			assert.deepEqual(
				await drawOf({ count: count, commit: fixtureCommit, root: place.path }),
				whole.slice(0, count),
			);
		}
		const share = (
			await drawOf({ count: 6, commit: fixtureCommit, root: place.path })
		).map((id) => id.split("-")[0]);
		assert.deepEqual(
			["go", "python", "typescript"].map(
				(language) => share.filter((item) => item === language).length,
			),
			[3, 2, 1],
		);
		assert.deepEqual(
			await drawOf({ count: 12, commit: fixtureCommit, root: place.path }),
			whole,
		);
		assert.notDeepEqual(
			await drawOf({ count: 12, commit: otherCommit, root: place.path }),
			whole,
		);
	});

	test("edge case: the image file holds the digest that the registry gives for each task, and stays as it was when the registry does not have an image", async (t) => {
		using place = new PlainDirectory();
		const server = await fakeRegistryOf(["a-v1.1", "b-v1.1"]);
		t.after(() => server.close());
		const imagePrefix = `127.0.0.1:${portOf(server)}/fixture/swe:`;
		const directory = join(place.path, fixtureCommit);
		writeTaskList(directory, {
			taskList: [
				{ id: "a", language: "go" },
				{ id: "b", language: "python" },
			],
			imagePrefix,
		});
		const imageFile = join(place.path, "deepswe-image.json");
		const pinned = await pinOf({ root: place.path, imageFile });
		assert.equal(pinned.status, 0, pinned.stderr);
		const text = readFileSync(imageFile, "utf8");
		assert.deepEqual(JSON.parse(text), {
			version: 1,
			commit: fixtureCommit,
			image: { a: digestOfTag("a-v1.1"), b: digestOfTag("b-v1.1") },
		});
		writeTaskList(directory, {
			taskList: [{ id: "c", language: "rust" }],
			imagePrefix,
		});
		const refused = await pinOf({ root: place.path, imageFile });
		assert.equal(refused.status, 1);
		assert.ok(
			errorLineOf(refused).startsWith(
				'error.deepswe.image.unavailable {"task":"c"',
			),
			refused.stderr,
		);
		assert.equal(readFileSync(imageFile, "utf8"), text);
	});
});
