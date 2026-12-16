import assert from "node:assert/strict";
import {
	chmodSync,
	type DisposableTempDir,
	existsSync,
	mkdtempDisposableSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	realpathSync,
	symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, delimiter, dirname, join, resolve } from "node:path";
import { describe, test } from "node:test";
import {
	accept,
	caseOf,
	cleanSource,
	type FileByPath,
	gate,
	git,
	lineListOf,
	passingTest,
	projectDirectory,
	push,
	type Run,
	refuse,
	refuseEach,
	repository,
	run,
	testSourceOf,
	writeFileByPath,
	writeProject,
} from "./support/gate.ts";

interface Attempt {
	branch: string;
	message: string;
	fileByPath: FileByPath;
	unstagedFileByPath?: FileByPath;
	reason: RegExp;
}

type CommitAttempt = Omit<Attempt, "reason">;

const subjectReason = /does not follow "<type>\(<scope>\): <subject>"/;
const branchReason = /does not follow "<type>\/#<issueNumber>-<alias>"/;
const usageReason = /Usage: node --run worktree -- /;
const addReason = /The worktree is not made: git cannot add /;
const installReason =
	/The worktree is removed: pnpm install did not install it with its git hooks/;
const installFileList = [
	"pnpm-lock.yaml",
	"pnpm-workspace.yaml",
	"agent/package.json",
	"client/package.json",
	"contracts/package.json",
];
const worktreeBranch = "feat/#7-sample";

const failingTest = testSourceOf(
	'test("happy case: one is two", () => {',
	"\tassert.equal(1, 2);",
	"});",
);
const pushReason = /The gate fails on refs\/heads\/feat\/#1-init at /;
const docTest = testSourceOf(
	...caseOf("test", '"happy case: the documents hold"'),
);
const codeTest = testSourceOf(
	'test("happy case: the code holds", () => {',
	"\tassert.equal(1, 2);",
	"});",
);
const gateRun = "Running the gate on";

const writeRepository = async (directory: string): Promise<void> => {
	writeProject(directory, { ".gitignore": "node_modules\n" });
	accept(await git(directory, ["init", "--quiet"]));
	accept(await git(directory, ["config", "user.name", "gate"]));
	accept(await git(directory, ["config", "user.email", "gate@kanthord.test"]));
	accept(
		await run({
			directory,
			command: "node",
			argumentList: ["--run", "prepare"],
		}),
	);
};

const commitIn = async (
	directory: string,
	attempt: CommitAttempt,
): Promise<Run> => {
	writeFileByPath(directory, attempt.fileByPath);
	const head = `refs/heads/${attempt.branch}`;
	await git(directory, ["symbolic-ref", "HEAD", head]);
	await git(directory, ["add", "--all"]);
	writeFileByPath(directory, attempt.unstagedFileByPath ?? {});
	return git(directory, ["commit", "--message", attempt.message]);
};

const remoteDirectory = (): DisposableTempDir =>
	mkdtempDisposableSync(join(tmpdir(), "kanthord-remote-"));

const addRemote = async (directory: string, remote: string): Promise<void> => {
	accept(await git(remote, ["init", "--quiet", "--bare"]));
	accept(await git(directory, ["remote", "add", "origin", remote]));
};

const gateRunCountOf = (output: string): number =>
	output.split(gateRun).length - 1;

describe("gate", { concurrency: true }, () => {
	test("happy case: accepts a clean project and runs its tests", async () => {
		const result = await gate({});
		accept(result);
		assert.match(result.output, /pass 1/);
	});

	test("edge case: refuses a badly formatted file and a lint error", async () => {
		await refuseEach([
			{
				path: "src/format.ts",
				source: "export const extra   =   1\n",
				reason: "Formatter would have printed",
			},
			{
				path: "src/lint.ts",
				source: "export const extra = (): void => {\n\tdebugger;\n};\n",
				reason: "noDebugger",
			},
		]);
	});

	test("edge case: refuses a type error and a failing test", async () => {
		const [mistyped, failing] = await Promise.all([
			gate({ "src/extra.ts": 'export const extra: number = "one";\n' }),
			gate({ "e2e/extra.test.ts": failingTest }),
		]);
		refuse(mistyped, /error TS2322/);
		refuse(failing, /fail 1/);
	});
});

describe("commit", { concurrency: true }, () => {
	const semantic = {
		branch: "feat/#1-init",
		message: "feat: add hat wobble",
		fileByPath: {},
	};

	test("happy case: accepts a semantic message on a semantic branch and on main", async () => {
		using project = projectDirectory();
		const directory = project.path;
		await writeRepository(directory);
		accept(await commitIn(directory, semantic));
		accept(
			await commitIn(directory, {
				branch: "fix/#2-lease",
				message: "fix(server): refuse an expired lease",
				fileByPath: {},
			}),
		);
		accept(
			await commitIn(directory, {
				branch: "main",
				message: "docs: add the plan",
				fileByPath: {},
			}),
		);
	});

	test("edge case: refuses each message and each branch that breaks a rule", async () => {
		const attemptList: Attempt[] = [
			{ ...semantic, message: "add hat wobble", reason: subjectReason },
			{
				...semantic,
				message: "feature: add hat wobble",
				reason: subjectReason,
			},
			{ ...semantic, message: "feat: add hat\rwobble", reason: subjectReason },
			{ ...semantic, branch: "feat/init", reason: branchReason },
			{ ...semantic, branch: "skeleton", reason: branchReason },
		];
		using project = projectDirectory();
		const directory = project.path;
		await writeRepository(directory);
		for (const attempt of attemptList) {
			refuse(await commitIn(directory, attempt), attempt.reason);
		}
	});

	test("edge case: accepts a change that fails the gate, and does not run the gate", async () => {
		using project = projectDirectory();
		const directory = project.path;
		await writeRepository(directory);
		const result = await commitIn(directory, {
			...semantic,
			fileByPath: {
				"e2e/extra.test.ts": failingTest,
				"src/extra.ts": "// note\nexport const extra = 1;\n",
			},
		});
		accept(result);
		assert.equal(gateRunCountOf(result.output), 0, result.output);
	});
});

const pushFrom = async (
	directory: string,
	attempt: CommitAttempt,
): Promise<Run> => {
	accept(
		await git(directory, ["switch", "--quiet", "-C", attempt.branch, "main"]),
	);
	accept(await commitIn(directory, attempt));
	return push(directory, [attempt.branch]);
};

interface ProgramNote {
	cache: string;
	git: string[];
	node: string[];
	podman: string[];
}

const noteTest = lineListOf(
	'import { existsSync, realpathSync, writeFileSync } from "node:fs";',
	'import { getCompileCacheDir } from "node:module";',
	'import { delimiter, join } from "node:path";',
	'import { test } from "node:test";',
	"",
	"const programListOf = (name: string): string[] =>",
	'\t(process.env.PATH ?? "")',
	"\t\t.split(delimiter)",
	"\t\t.map((directory) => join(directory, name))",
	"\t\t.filter((program) => existsSync(program))",
	"\t\t.slice(0, 1)",
	"\t\t.flatMap((program) => [program, realpathSync(program)]);",
	"",
	'test("happy case: the gate notes the programs that its PATH finds first", () => {',
	"\twriteFileSync(",
	'\t\tprocess.env.PROGRAM_NOTE ?? "",',
	"\t\tJSON.stringify({",
	'\t\t\tcache: getCompileCacheDir() ?? "",',
	'\t\t\tgit: programListOf("git"),',
	'\t\t\tnode: programListOf("node"),',
	'\t\t\tpodman: programListOf("podman"),',
	"\t\t}),",
	"\t);",
	"});",
);

const programDirectory = (): DisposableTempDir =>
	mkdtempDisposableSync(join(tmpdir(), "kanthord-program-"));

interface Removal {
	name: string;
	place: string;
}

const linkEveryOther = (directory: string, removal: Removal): string => {
	const copy = mkdtempSync(join(removal.place, "bin-"));
	const entryList = readdirSync(directory).filter(
		(entry) => entry !== removal.name,
	);
	for (const entry of entryList) {
		symlinkSync(resolve(directory, entry), join(copy, entry));
	}
	return copy;
};

const pathWithout = (removal: Removal): string =>
	[...new Set((process.env.PATH ?? "").split(delimiter))]
		.map((directory) =>
			existsSync(join(directory, removal.name))
				? linkEveryOther(directory, removal)
				: directory,
		)
		.join(delimiter);

describe("push", { concurrency: true }, () => {
	const semantic = {
		branch: "feat/#1-init",
		message: "feat: add hat wobble",
		fileByPath: {},
	};

	test("happy case: accepts a push whose tip passes the gate", async () => {
		using project = projectDirectory();
		const directory = project.path;
		await writeRepository(directory);
		using remote = remoteDirectory();
		await addRemote(directory, remote.path);
		accept(
			await commitIn(directory, {
				...semantic,
				fileByPath: { "e2e/extra.test.ts": passingTest },
			}),
		);
		const result = await push(directory, [semantic.branch]);
		accept(result);
		assert.equal(gateRunCountOf(result.output), 1, result.output);
		assert.match(result.output, /with the full scope/);
		assert.doesNotMatch(result.output, /fatal:/);
	});

	test("edge case: runs the gate once per pushed tree, and not on an earlier commit nor on a deletion", async () => {
		using project = projectDirectory();
		const directory = project.path;
		await writeRepository(directory);
		using remote = remoteDirectory();
		await addRemote(directory, remote.path);
		accept(
			await commitIn(directory, {
				...semantic,
				fileByPath: { "e2e/extra.test.ts": failingTest },
			}),
		);
		accept(
			await commitIn(directory, {
				...semantic,
				fileByPath: { "e2e/extra.test.ts": passingTest },
			}),
		);
		accept(await git(directory, ["branch", "feat/#2-same"]));
		const pushed = await push(directory, [semantic.branch, "feat/#2-same"]);
		accept(pushed);
		assert.equal(gateRunCountOf(pushed.output), 1, pushed.output);
		const deleted = await push(directory, ["--delete", semantic.branch]);
		accept(deleted);
		assert.equal(gateRunCountOf(deleted.output), 0, deleted.output);
	});

	test("edge case: judges the pushed tip and not the working files, and refuses a tip that fails the gate", async () => {
		using project = projectDirectory();
		const directory = project.path;
		await writeRepository(directory);
		using remote = remoteDirectory();
		await addRemote(directory, remote.path);
		accept(
			await commitIn(directory, {
				...semantic,
				fileByPath: { "e2e/extra.test.ts": failingTest },
				unstagedFileByPath: { "e2e/extra.test.ts": passingTest },
			}),
		);
		refuse(await push(directory, [semantic.branch]), pushReason);
		accept(
			await commitIn(directory, {
				...semantic,
				fileByPath: { "src/extra.ts": "// note\nexport const extra = 1;\n" },
				unstagedFileByPath: { "src/extra.ts": cleanSource },
			}),
		);
		refuse(
			await push(directory, [semantic.branch]),
			/A code comment is forbidden/,
		);
		accept(
			await commitIn(directory, {
				...semantic,
				unstagedFileByPath: { "e2e/extra.test.ts": failingTest },
			}),
		);
		accept(await push(directory, [semantic.branch]));
	});

	test("edge case: runs the document tests for a push of documents, the static checks and the changed tests for a push of E2E tests, and the full gate for any other push", async () => {
		using project = projectDirectory();
		const directory = project.path;
		await writeRepository(directory);
		using remote = remoteDirectory();
		await addRemote(directory, remote.path);
		accept(
			await commitIn(directory, {
				branch: "main",
				message: "chore: add the base",
				fileByPath: {
					"e2e/skills.test.ts": docTest,
					"e2e/code.test.ts": codeTest,
				},
			}),
		);
		accept(
			await git(directory, [
				"push",
				"--quiet",
				"--no-verify",
				"origin",
				"main",
			]),
		);
		const doc = await pushFrom(directory, {
			branch: "docs/#1-plan",
			message: "docs: add the plan",
			fileByPath: {
				"docs/vocabulary.md": "# Vocabulary\n",
				".agents/plans/probe.md": "# Plan\n",
				".agents/plans/probe/0-slice.md": "# Slice\n",
				"AGENTS.md": "# Agents\n",
				".agents/skills/probe/SKILL.md": "---\nname: probe\n---\n",
			},
		});
		accept(doc);
		assert.match(doc.output, /with the doc scope/);
		assert.match(doc.output, /the documents hold/);
		assert.doesNotMatch(doc.output, /the code holds/);
		assert.doesNotMatch(doc.output, /Checked \d+ files/);
		refuse(
			await pushFrom(directory, {
				branch: "test/#2-extra",
				message: "test: add a test",
				fileByPath: {
					"e2e/extra.test.ts": `// note\n${passingTest}`,
				},
			}),
			/A code comment is forbidden/,
		);
		const tested = await pushFrom(directory, {
			branch: "test/#2-extra",
			message: "test: add a test",
			fileByPath: {
				"e2e/extra.test.ts": passingTest,
				".agents/plans/probe.md": "# Plan\n",
			},
		});
		accept(tested);
		assert.match(tested.output, /with the test scope/);
		assert.match(tested.output, /pass 1/);
		assert.doesNotMatch(tested.output, /the code holds|the documents hold/);
		const code = await pushFrom(directory, {
			branch: "feat/#3-code",
			message: "feat: add the code",
			fileByPath: {
				"docs/extra.ts": cleanSource,
				".agents/plans/probe.md": "# Plan\n",
			},
		});
		refuse(code, /The gate fails on refs\/heads\/feat\/#3-code at /);
		assert.match(code.output, /with the full scope/);
		assert.match(code.output, /the code holds/);
	});

	test("edge case: finds node and podman in the first directory of the PATH of the gate, as the PATH of the push finds them, passes over a podman that is a file without the right to run or a directory, finds git as the push does, links no podman that the PATH of the push does not hold, and runs its tests with a compile cache of its own", async () => {
		using project = projectDirectory();
		const directory = project.path;
		await writeRepository(directory);
		using remote = remoteDirectory();
		await addRemote(directory, remote.path);
		using place = programDirectory();
		const stub = join(place.path, "stub", "podman");
		writeFileByPath(place.path, {
			"plain/podman": "#!/bin/sh\n",
			"folder/podman/keep": "",
			"stub/podman": "#!/bin/sh\n",
		});
		chmodSync(stub, 0o755);
		const note = join(place.path, "note.json");
		const gateBase = join(tmpdir(), "kanthord-push-gate-");
		const caseList = [
			{
				path: [
					join(place.path, "plain"),
					join(place.path, "folder"),
					dirname(stub),
					process.env.PATH ?? "",
				].join(delimiter),
				podmanList: [realpathSync(stub)],
			},
			{
				path: pathWithout({ name: "podman", place: place.path }),
				podmanList: [],
			},
		];
		for (const [index, item] of caseList.entries()) {
			const environment = {
				PATH: item.path,
				PROGRAM_NOTE: note,
				NODE_COMPILE_CACHE: join(place.path, "cache-of-the-push"),
				NODE_DISABLE_COMPILE_CACHE: "1",
			};
			accept(
				await commitIn(directory, {
					...semantic,
					fileByPath: {
						"e2e/extra.test.ts": noteTest,
						"src/extra.ts": `export const extra = ${index};\n`,
					},
				}),
			);
			const found = await run({
				directory,
				command: "git",
				argumentList: [
					"-c",
					"alias.found=!command -v git && command -v node",
					"found",
				],
				environment,
			});
			accept(found);
			const [gitFound = "", nodeFound = ""] = found.output.trim().split("\n");
			const pushed = await run({
				directory,
				command: "git",
				argumentList: ["push", "--quiet", "origin", semantic.branch],
				environment,
			});
			accept(pushed);
			const noted: ProgramNote = JSON.parse(readFileSync(note, "utf8"));
			const [gitPlace = "", ...gitRest] = noted.git;
			assert.ok(!gitPlace.startsWith(gateBase), gitPlace);
			assert.deepEqual(gitRest, [realpathSync(gitFound)]);
			const [nodeLink = "", ...nodeRest] = noted.node;
			const holder = dirname(nodeLink);
			assert.ok(holder.startsWith(gateBase), holder);
			assert.equal(basename(holder), "bin");
			assert.deepEqual(nodeRest, [realpathSync(nodeFound)]);
			assert.equal(
				dirname(noted.cache),
				join(dirname(holder), "compile-cache"),
			);
			assert.deepEqual(
				noted.podman,
				item.podmanList.flatMap((program) => [join(holder, "podman"), program]),
			);
		}
	});
});

const installFileByPath = (): FileByPath =>
	Object.fromEntries(
		installFileList.map((path) => [
			path,
			readFileSync(join(repository, path), "utf8"),
		]),
	);

const worktree = (directory: string, argumentList: string[]): Promise<Run> =>
	run({
		directory,
		command: "node",
		argumentList: ["--run", "worktree", "--", ...argumentList],
	});

const pushMain = async (directory: string, message: string): Promise<void> => {
	accept(await git(directory, ["symbolic-ref", "HEAD", "refs/heads/main"]));
	accept(await git(directory, ["add", "--all"]));
	accept(await git(directory, ["commit", "--quiet", "--message", message]));
	accept(
		await git(directory, ["push", "--quiet", "--no-verify", "origin", "main"]),
	);
};

const writeWorkspace = (directory: string): void =>
	writeFileByPath(directory, {
		".gitignore": "node_modules\n.dev/\n",
		...installFileByPath(),
	});

const textOf = async (
	directory: string,
	argumentList: string[],
): Promise<string> => {
	const result = await git(directory, argumentList);
	accept(result);
	return result.output.trim();
};

const branchStateOf = async (directory: string): Promise<string[]> => [
	await textOf(directory, ["worktree", "list", "--porcelain"]),
	await textOf(directory, ["branch", "--list"]),
];

const withDependency = (directory: string): string => {
	const manifest = JSON.parse(
		readFileSync(join(directory, "package.json"), "utf8"),
	);
	return `${JSON.stringify({ ...manifest, dependencies: { "is-odd": "3.0.1" } }, null, "\t")}\n`;
};

describe("worktree", { concurrency: true }, () => {
	test("happy case: makes the worktree of a new branch from origin/main under .dev/, installs it, and its git hooks run", async () => {
		using project = projectDirectory();
		const directory = project.path;
		await writeRepository(directory);
		using remote = remoteDirectory();
		await addRemote(directory, remote.path);
		writeWorkspace(directory);
		await pushMain(directory, "chore: add the workspace");
		const pushed = await textOf(directory, ["rev-parse", "origin/main"]);
		accept(
			await git(directory, [
				"commit",
				"--quiet",
				"--allow-empty",
				"--message",
				"chore: keep a local commit",
			]),
		);
		const result = await worktree(directory, [worktreeBranch]);
		accept(result);
		const made = join(realpathSync(directory), ".dev", "7-sample");
		assert.ok(result.output.split("\n").includes(made), result.output);
		assert.equal(
			await textOf(made, ["branch", "--show-current"]),
			worktreeBranch,
		);
		assert.equal(await textOf(made, ["rev-parse", "HEAD"]), pushed);
		assert.ok(existsSync(join(made, "node_modules", ".bin", "biome")));
		refuse(
			await git(made, [
				"commit",
				"--allow-empty",
				"--message",
				"add hat wobble",
			]),
			subjectReason,
		);
		accept(
			await git(made, [
				"commit",
				"--quiet",
				"--allow-empty",
				"--message",
				"feat: add hat wobble",
			]),
		);
	});

	test("edge case: refuses a missing branch, a branch name that breaks the rule, a branch that exists and a worktree that pnpm cannot install, and leaves no worktree and no branch behind", async () => {
		using project = projectDirectory();
		const directory = project.path;
		await writeRepository(directory);
		using remote = remoteDirectory();
		await addRemote(directory, remote.path);
		writeWorkspace(directory);
		await pushMain(directory, "chore: add the workspace");
		accept(await worktree(directory, [worktreeBranch]));
		const made = await branchStateOf(directory);
		refuse(await worktree(directory, []), usageReason);
		refuse(await worktree(directory, ["feat/sample"]), branchReason);
		refuse(await worktree(directory, [worktreeBranch]), addReason);
		assert.deepEqual(await branchStateOf(directory), made);
		writeFileByPath(directory, { "package.json": withDependency(directory) });
		await pushMain(directory, "chore: add a dependency");
		const pushed = await branchStateOf(directory);
		refuse(await worktree(directory, ["feat/#8-broken"]), installReason);
		assert.deepEqual(await branchStateOf(directory), pushed);
		assert.equal(existsSync(join(directory, ".dev", "8-broken")), false);
	});
});
