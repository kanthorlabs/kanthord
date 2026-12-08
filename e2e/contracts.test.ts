import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import {
	cpSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	renameSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { describe, test } from "node:test";

interface Run {
	status: number | null;
	output: string;
}

interface EditParams {
	directory: string;
	path: string;
	from: string;
	to: string;
}

interface RecordEdit {
	prefix: string;
	position: number;
	from: string;
	to: string;
}

type Change = RecordEdit | ((directory: string) => void);

interface Refusal {
	name: string;
	change: Change;
	reason: RegExp;
}

interface Acceptance {
	name: string;
	change: Change;
	shown?: RegExp;
	hidden?: RegExp;
}

const repository = resolve(import.meta.dirname, "..");
const command = join(repository, "contracts", "src", "command.ts");
const exampleDirectory = join(repository, "contracts", "example");
const executionId = "execution_01M97XEYRE88BQE94WCW644Y64";
const completedExecutionId = "execution_01M97XEYRDEXXFFW2QQCVZ46F4";
const sessionLink = `file/${completedExecutionId}/session.jsonl`;
const taskIdLine = "id: task_01M97XEYRA9D1B7D0JV2Y94545";
const address = "git@github.com:kanthorlabs/example.git#main";
const verification =
	"verification:\n  - pnpm run check\n  - pnpm run test:health";
const acceptedOutput = /The task directory follows the contract/;

const contract = (argumentList: string[]): Promise<Run> =>
	new Promise((settle) => {
		execFile(
			"node",
			[command, ...argumentList],
			{ encoding: "utf8" },
			(error, stdout, stderr) => {
				const code = error === null ? 0 : error.code;
				settle({
					status: typeof code === "number" ? code : null,
					output: `${stdout}${stderr}`,
				});
			},
		);
	});

const withDirectory = async <Result>(
	use: (directory: string) => Promise<Result>,
): Promise<Result> => {
	const directory = mkdtempSync(join(tmpdir(), "kanthord-contract-"));
	try {
		return await use(directory);
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
};

const validateAfter = (example: string, change: Change): Promise<Run> =>
	withDirectory((directory) => {
		cpSync(join(exampleDirectory, example), directory, { recursive: true });
		applyChange(directory, change);
		return contract(["validate", directory]);
	});

const pathListOf = (directory: string, prefix: string): string[] =>
	readdirSync(join(directory, dirname(prefix)))
		.map((name) => join(dirname(prefix), name))
		.filter((path) => path.startsWith(prefix))
		.sort();

const pathOf = (directory: string, prefix: string): string => {
	const path = pathListOf(directory, prefix)[0];
	assert.ok(path, `no file starts with ${prefix}`);
	return path;
};

const evidencePathOf = (directory: string, position: number): string => {
	const path = pathListOf(directory, "output/evidence_")[position];
	assert.ok(path, `no evidence at position ${position}`);
	return path;
};

const edit = (params: EditParams): void => {
	const file = join(params.directory, params.path);
	const text = readFileSync(file, "utf8");
	assert.ok(text.includes(params.from), `${params.path} holds ${params.from}`);
	writeFileSync(file, text.replace(params.from, params.to));
};

const editTask = (from: string, to: string): RecordEdit => ({
	prefix: "input/task_",
	position: 0,
	from,
	to,
});

const editExecution = (from: string, to: string): RecordEdit => ({
	prefix: "output/execution_",
	position: 0,
	from,
	to,
});

const editEvidence = (
	position: number,
	change: Omit<EditParams, "directory" | "path">,
): RecordEdit => ({ prefix: "output/evidence_", position, ...change });

const editRecord = (directory: string, recordEdit: RecordEdit): void => {
	const path = pathListOf(directory, recordEdit.prefix)[recordEdit.position];
	assert.ok(
		path,
		`no file starts with ${recordEdit.prefix} at position ${recordEdit.position}`,
	);
	edit({ directory, path, from: recordEdit.from, to: recordEdit.to });
};

const applyChange = (directory: string, change: Change): void => {
	if (typeof change === "function") {
		change(directory);
		return;
	}
	editRecord(directory, change);
};

const otherId = (id: string): string =>
	`${id.slice(0, -1)}${id.endsWith("0") ? "1" : "0"}`;

const idOf = (path: string): string =>
	path.slice(path.lastIndexOf("/") + 1, -3);

const refuse = (result: Run, reason: RegExp): void => {
	assert.equal(result.status, 1, result.output);
	assert.match(result.output, reason);
};

const accept = (result: Run): void => {
	assert.equal(result.status, 0, result.output);
	assert.match(result.output, acceptedOutput);
};

const refuseEach = async (
	example: string,
	refusalList: Refusal[],
): Promise<void> => {
	const failureList = await Promise.all(
		refusalList.map(async (refusal) => {
			const result = await validateAfter(example, refusal.change);
			const isRefused =
				result.status === 1 && refusal.reason.test(result.output);
			return isRefused ? [] : [`${refusal.name}: ${result.output}`];
		}),
	);
	assert.deepEqual(failureList.flat(), []);
};

const acceptEach = async (
	example: string,
	acceptanceList: Acceptance[],
): Promise<void> => {
	const failureList = await Promise.all(
		acceptanceList.map(async (acceptance) => {
			const result = await validateAfter(example, acceptance.change);
			const isAccepted =
				result.status === 0 &&
				acceptedOutput.test(result.output) &&
				(acceptance.shown?.test(result.output) ?? true) &&
				!(acceptance.hidden?.test(result.output) ?? false);
			return isAccepted ? [] : [`${acceptance.name}: ${result.output}`];
		}),
	);
	assert.deepEqual(failureList.flat(), []);
};

const sessionFileOf = (directory: string): string =>
	join(directory, "output", "file", completedExecutionId, "session.jsonl");

const keep: Change = () => {};

describe("validate a task", { concurrency: true }, () => {
	test("happy case: accepts each example", async () => {
		await Promise.all(
			readdirSync(exampleDirectory).map(async (example) => {
				accept(await validateAfter(example, keep));
			}),
		);
	});

	test("edge case: accepts a heading inside a section that is not the heading of a section", async () => {
		await acceptEach("available", [
			{
				name: "inside a fenced code block",
				change: editTask(
					"## Criterion",
					"```\n## Not a section\n```\n\n## Criterion",
				),
			},
			{
				name: "inside a fence of another character",
				change: editTask(
					"## Criterion",
					"~~~\n```\n## Not a section\n~~~\n\n## Criterion",
				),
			},
			{
				name: "a level 1 heading inside a section",
				change: editTask("## Criterion", "# Note\n\nText.\n\n## Criterion"),
			},
			{
				name: "inside a block quote",
				change: editTask("## Criterion", "> ## Quoted\n\n## Criterion"),
			},
		]);
	});

	test("edge case: accepts each value at the limit of the schema", async () => {
		await acceptEach("available", [
			{
				name: "a status of the error side",
				change: editTask("status: 1", "status: -3"),
			},
			{
				name: "an empty verification list",
				change: editTask(verification, "verification: []"),
			},
			{
				name: "a label prefix of 253 characters",
				change: editTask(
					"  worker: coder",
					`  ${"a".repeat(253)}/worker: coder`,
				),
			},
			{
				name: "a label key with a prefix",
				change: editTask("  worker: coder", "  kanthord.io/worker: coder"),
			},
			{
				name: "an empty label value",
				change: editTask("  worker: coder", '  tier: ""'),
			},
			{
				name: "a label value with a dash, an underscore and a dot",
				change: editTask(
					"  worker: coder",
					"  app.kubernetes.io/name: my-app_1.0",
				),
			},
			...[
				"https://github.com/kanthorlabs/example.git#v1.0.0",
				"ssh://git@github.com/kanthorlabs/example.git#3f2a9c1",
				"file:///srv/git/example.git#main",
			].map((accepted) => ({
				name: `the repository binding ${accepted}`,
				change: editTask(address, accepted),
			})),
		]);
	});

	test("edge case: accepts a record after it removed what carries no meaning", async () => {
		await acceptEach("available", [
			{
				name: "a byte order mark at the start of the file",
				change: (directory) => {
					const file = join(directory, pathOf(directory, "input/task_"));
					writeFileSync(file, `\uFEFF${readFileSync(file, "utf8")}`);
				},
			},
			{
				name: "a file with CRLF line endings",
				change: (directory) => {
					const file = join(directory, pathOf(directory, "input/task_"));
					writeFileSync(
						file,
						readFileSync(file, "utf8").replaceAll("\n", "\r\n"),
					);
				},
			},
			{
				name: "a status in another form of the same integer",
				change: editTask("status: 1", "status: 1.0"),
			},
			{
				name: "an external with a query",
				change: editTask(
					"https://github.com/kanthorlabs/example/issues/12",
					"https://github.com/kanthorlabs/example/issues?q=is%3Aopen",
				),
			},
			{
				name: "a section heading with spaces before it and after it",
				change: editTask("## Criterion", "  ## Criterion  "),
			},
			{
				name: "a section heading with a closing sequence",
				change: editTask("## Criterion", "##  Criterion ##"),
			},
			{
				name: "a name with spaces around it",
				change: editTask(
					"name: Add a health endpoint",
					"name: '  Add a health endpoint  '",
				),
			},
			{
				name: "a command with a space at the end",
				change: editTask("  - pnpm run check", "  - 'pnpm run check '"),
			},
			{
				name: "an external with spaces around it",
				change: editTask(
					"https://github.com/kanthorlabs/example/issues/12",
					"' https://github.com/kanthorlabs/example/issues/12 '",
				),
			},
			{
				name: "a repository binding with spaces around it",
				change: editTask(address, `' ${address} '`),
			},
			{
				name: "an id with a space after it",
				change: editTask(taskIdLine, `id: '${taskIdLine.slice(4)} '`),
			},
		]);
	});

	test("edge case: refuses a record file that breaks the format", async () => {
		await refuseEach("available", [
			{
				name: "an id that differs from the name of the file",
				change: (directory) => {
					const path = pathOf(directory, "input/task_");
					renameSync(
						join(directory, path),
						join(directory, "input", `${otherId(idOf(path))}.md`),
					);
				},
				reason: /input\/task_.*: error\.task\.id\.file_name_mismatch/,
			},
			{
				name: "a carriage return with no line feed after it",
				change: editTask(
					"The endpoint needs no token.",
					"The endpoint\rneeds no token.",
				),
				reason: /input\/task_.*: error\.task\.file\.carriage_return/,
			},
			{
				name: "a key that appears twice",
				change: editTask("status: 1", "status: 1\nstatus: 1"),
				reason:
					/input\/task_.*: error\.task\.frontmatter\.malformed \{"reason":"Map keys must be unique/,
			},
			{
				name: "a missing section",
				change: editTask("## Criterion", "Criterion"),
				reason: /input\/task_.*: error\.task\.criterion\.missing_section/,
			},
			{
				name: "an unknown section",
				change: editTask("## Criterion", "## Note\n\nText.\n\n## Criterion"),
				reason:
					/input\/task_.*: error\.task\.section\.unknown \{"heading":"Note"\}/,
			},
			{
				name: "a section out of order",
				change: (directory) => {
					applyChange(directory, editTask("## Requirement", "## Swap"));
					applyChange(directory, editTask("## Criterion", "## Requirement"));
					applyChange(directory, editTask("## Swap", "## Criterion"));
				},
				reason: /input\/task_.*: error\.task\.section\.out_of_order/,
			},
			{
				name: "text before the first section",
				change: editTask("## Requirement", "Some text.\n\n## Requirement"),
				reason: /input\/task_.*: error\.task\.body\.text_before_section/,
			},
			{
				name: "a NUL character in a section",
				change: editTask(
					"The endpoint needs no token.",
					"The endpoint\u0000needs no token.",
				),
				reason: /input\/task_.*: error\.task\.file\.null_character/,
			},
			{
				name: "a section heading that is inline code",
				change: editTask("## Criterion", "## `Criterion`"),
				reason:
					/input\/task_.*: error\.task\.section\.malformed_heading \{"heading":"Criterion"\}/,
			},
			{
				name: "a section heading in the setext form",
				change: editTask("## Criterion", "Criterion\n---"),
				reason:
					/input\/task_.*: error\.task\.section\.malformed_heading \{"heading":"Criterion"\}/,
			},
			{
				name: "input that is a file",
				change: (directory) => {
					rmSync(join(directory, "input"), { recursive: true });
					writeFileSync(join(directory, "input"), "text");
				},
				reason: /input: error\.directory\.input\.not_a_directory/,
			},
			{
				name: "input that is a symbolic link",
				change: (directory) => {
					renameSync(join(directory, "input"), join(directory, "elsewhere"));
					symlinkSync(join(directory, "elsewhere"), join(directory, "input"));
				},
				reason: /input: error\.directory\.input\.symbolic_link/,
			},
			{
				name: "two task records",
				change: (directory) => {
					const path = pathOf(directory, "input/task_");
					const id = idOf(path);
					const copy = `input/${otherId(id)}.md`;
					cpSync(join(directory, path), join(directory, copy));
					edit({ directory, path: copy, from: id, to: otherId(id) });
				},
				reason: /input: error\.directory\.task\.not_single \{"count":2\}/,
			},
		]);
	});

	test("edge case: refuses a column that breaks the schema", async () => {
		await refuseEach("available", [
			{
				name: "an id of another entity",
				change: editTask("id: task_", "id: job_"),
				reason: /input\/task_.*: error\.task\.id\.malformed_pattern/,
			},
			...[
				"task_01m981gb8re1mzat152cfpm7zz",
				"task_01M981GB8RE1MZAT152CFPM7ZI",
				"task_01M981GB8RE1MZAT152CFPM7Z",
				"task_81M981GB8RE1MZAT152CFPM7ZZ",
				"task_01M981GB8RE1MZAT152CFPM7ZZZ",
				"task01M981GB8RE1MZAT152CFPM7ZZ",
				"01M981GB8RE1MZAT152CFPM7ZZ",
			].map((id) => ({
				name: `the id ${id}`,
				change: editTask(taskIdLine, `id: ${id}`),
				reason: /input\/task_.*: error\.task\.id\.malformed_pattern/,
			})),
			{
				name: "an unknown column",
				change: editTask("status: 1", "status: 1\npriority: 1"),
				reason:
					/input\/task_.*: error\.task\.column\.unknown \{"column":"priority"\}/,
			},
			{
				name: "a missing column",
				change: editTask("name: Add a health endpoint\n", ""),
				reason: /input\/task_.*: error\.task\.name\.missing/,
			},
			{
				name: "a column of the wrong type",
				change: editTask("status: 1", "status: available"),
				reason: /input\/task_.*: error\.task\.status\.unknown_value/,
			},
			{
				name: "a status outside the enum",
				change: editTask("status: 1", "status: 4"),
				reason: /input\/task_.*: error\.task\.status\.unknown_value/,
			},
			{
				name: "another version",
				change: editTask("version: 1", "version: 2"),
				reason: /input\/task_.*: error\.task\.version\.unsupported/,
			},
			{
				name: "the same command twice",
				change: editTask("  - pnpm run test:health", "  - pnpm run check"),
				reason: /input\/task_.*: error\.task\.verification\.duplicated_command/,
			},
			{
				name: "a name of one space",
				change: editTask("name: Add a health endpoint", "name: ' '"),
				reason: /input\/task_.*: error\.task\.name\.too_small/,
			},
			{
				name: "a name with a carriage return",
				change: editTask("name: Add a health endpoint", 'name: "a\\rb"'),
				reason: /input\/task_.*: error\.task\.name\.not_single_line/,
			},
			{
				name: "a name with a tab",
				change: editTask("name: Add a health endpoint", 'name: "a\\tb"'),
				reason: /input\/task_.*: error\.task\.name\.control_character/,
			},
			{
				name: "a name with a C1 control character",
				change: editTask("name: Add a health endpoint", 'name: "a\\x9bb"'),
				reason: /input\/task_.*: error\.task\.name\.control_character/,
			},
			{
				name: "the same command twice, one of them with a space at the end",
				change: editTask("  - pnpm run test:health", "  - 'pnpm run check '"),
				reason: /input\/task_.*: error\.task\.verification\.duplicated_command/,
			},
			{
				name: "an external with a user name and a password",
				change: editTask(
					"https://github.com/kanthorlabs/example/issues/12",
					"https://user:secret@jira.example.com/browse/K-1",
				),
				reason:
					/input\/task_.*: error\.task\.externals\.credential_in_url \{"path":"externals.github.issue"\}/,
			},
			{
				name: "an external with a password after an empty host",
				change: editTask(
					"https://github.com/kanthorlabs/example/issues/12",
					"https:///user:secret@jira.example.com/browse/K-1",
				),
				reason: /input\/task_.*: error\.task\.externals\.not_web_url/,
			},
			{
				name: "an external with no slash after the protocol",
				change: editTask(
					"https://github.com/kanthorlabs/example/issues/12",
					"'https:example.com'",
				),
				reason: /input\/task_.*: error\.task\.externals\.not_web_url/,
			},
			{
				name: "an external key that is __proto__",
				change: editTask("  github.issue: ", "  __proto__: "),
				reason:
					/input\/task_.*: error\.task\.externals\.malformed_key \{"path":"externals.__proto__"\}/,
			},
			{
				name: "an external that is not an http or https URL",
				change: editTask(
					"https://github.com/kanthorlabs/example/issues/12",
					"javascript:alert(1)",
				),
				reason:
					/input\/task_.*: error\.task\.externals\.not_web_url \{"path":"externals.github.issue"\}/,
			},
		]);
	});

	test("edge case: refuses a label outside the syntax of Kubernetes", async () => {
		const keyReason = /input\/task_.*: error\.task\.label\.malformed_key/;
		const valueReason =
			/input\/task_.*: error\.task\.label\.malformed_value \{"path":"label.worker"\}/;
		await refuseEach("available", [
			...[
				"co der: x",
				"-worker: x",
				"a/b/c: x",
				"__proto__: x",
				`${"a".repeat(254)}/worker: coder`,
			].map((line) => ({
				name: `the label ${line}`,
				change: editTask("  worker: coder", `  ${line}`),
				reason: keyReason,
			})),
			...["co der", "coder-", "x".repeat(64)].map((value) => ({
				name: `the label value ${value}`,
				change: editTask("worker: coder", `worker: ${value}`),
				reason: valueReason,
			})),
		]);
	});

	test("edge case: refuses a binding outside the supported forms", async () => {
		const addressListByReason = {
			missing_position: ["git@github.com:kanthorlabs/example.git"],
			unsupported_protocol: [
				"http://github.com/kanthorlabs/example.git#main",
				"git://github.com/kanthorlabs/example.git#main",
				"ext::sh#main",
				"fd::17#main",
			],
			malformed: [
				"ext::sh -c id#main",
				"--upload-pack=touch /tmp/x#main",
				"-oProxyCommand=id:repo#main",
				"https://a.invalid\\@b.invalid/example.git#main",
			],
			credential_in_address: [
				"https://user:secret@github.com/kanthorlabs/example.git#main",
				"https://token@github.com/kanthorlabs/example.git#main",
				"ssh://git:secret@github.com/kanthorlabs/example.git#main",
				"ssh://git:@github.com/kanthorlabs/example.git#main",
			],
			query_in_address: [
				"https://github.com/kanthorlabs/example.git?x=1#main",
				"https://github.com/kanthorlabs/example.git?#main",
			],
			malformed_host: [
				"file://host/srv/git/example.git#main",
				"ssh://-oProxyCommand=id/example.git#main",
				"ssh://-x@github.com/kanthorlabs/example.git#main",
				"git@-oProxyCommand=id:example.git#main",
				"https://-oproxy.example/kanthorlabs/example.git#main",
				"https://GitHub.com/kanthorlabs/example.git#main",
				"git@GitHub.com:kanthorlabs/example.git#main",
				"ssh://git@GitHub.com/kanthorlabs/example.git#main",
				"https://github.com:443/kanthorlabs/example.git#main",
				"ssh://git@github.com:/kanthorlabs/example.git#main",
			],
			malformed_path: [
				"https://github.com/#main",
				"git@github.com:#main",
				"https://github.com/kanthorlabs/../example.git#main",
				"https://github.com/kanthorlabs/./example.git#main",
				"https://github.com/kanthorlabs/%2e%2e/example.git#main",
				"git@github.com:kanthorlabs/../example.git#main",
			],
			malformed_position: [
				"",
				"-main",
				"a..b",
				"a b",
				"a~1",
				"a^",
				"a:b",
				"x.lock",
				"a/",
				"a//b",
				"a/.b",
				".a",
				"a.lock/b",
			].map((position) => `git@github.com:kanthorlabs/example.git#${position}`),
		};
		await refuseEach("available", [
			{
				name: "an unknown binding kind",
				change: editTask("  repository: ", "  storage: "),
				reason:
					/input\/task_.*: error\.task\.bindings\.unknown_key \{"path":"bindings","key":"storage"\}/,
			},
			...Object.entries(addressListByReason).flatMap(([reason, refusedList]) =>
				refusedList.map((refused) => ({
					name: `the repository binding ${refused}`,
					change: editTask(address, `'${refused}'`),
					reason: new RegExp(
						`input/task_.*: error\\.task\\.bindings\\.${reason} \\{"path":"bindings.repository"\\}`,
					),
				})),
			),
		]);
	});
});

const isGitPosition = (position: string): Promise<boolean> =>
	new Promise((settle) => {
		execFile("git", ["check-ref-format", `refs/heads/${position}`], (error) => {
			settle(error === null);
		});
	});

describe("position of a repository binding", { concurrency: true }, () => {
	test("happy case: accepts a branch, a tag and a commit that git accepts", async () => {
		const positionList = ["main", "feature/x", "v1.0.0", "3f2a9c1"];
		assert.deepEqual(await Promise.all(positionList.map(isGitPosition)), [
			true,
			true,
			true,
			true,
		]);
		await acceptEach(
			"available",
			positionList.map((position) => ({
				name: `the position ${position}`,
				change: editTask(address, `'${address.replace("main", position)}'`),
			})),
		);
	});

	test("edge case: refuses each position that git check-ref-format refuses", async () => {
		const positionList = [
			"a..b",
			"x.lock",
			"a.lock/b",
			"a//b",
			"a/.b",
			".a",
			"a/",
			"a.",
			"a@{b",
			"a~1",
			"a^",
			"a:b",
			"a b",
			"a[b",
			"a*",
		];
		assert.deepEqual(
			(await Promise.all(positionList.map(isGitPosition))).filter(
				(isAccepted) => isAccepted,
			),
			[],
		);
		await refuseEach(
			"available",
			positionList.map((position) => ({
				name: `the position ${position}`,
				change: editTask(address, `'${address.replace("main", position)}'`),
				reason: /error\.task\.bindings\.malformed_position/,
			})),
		);
	});
});

describe("usage", { concurrency: true }, () => {
	test("happy case: prints the path of the new task and the outcome of a directory, with exit code 0", async () => {
		await withDirectory(async (directory) => {
			const created = await contract(["new", "task", directory]);
			assert.equal(created.status, 0, created.output);
			assert.match(created.output, /input\/task_\w+\.md\n$/);
		});
		const validated = await contract([
			"validate",
			join(exampleDirectory, "completed"),
		]);
		assert.equal(validated.status, 0, validated.output);
		assert.match(validated.output, /Outcome: completed\n$/);
	});

	test("edge case: answers a command line that it does not know with the usage text and exit code 2", async () => {
		const runList = await Promise.all([
			contract(["validate", "--json", join(exampleDirectory, "completed")]),
			contract(["validate", "-x"]),
			contract(["new", "task", "--force"]),
			contract(["remove", "x"]),
			contract([]),
		]);
		for (const run of runList) {
			assert.equal(run.status, 2, run.output);
			assert.match(run.output, /^Usage:/);
		}
	});
});

describe("new task", { concurrency: true }, () => {
	test("happy case: writes a task that follows the contract after its sections are filled", async () => {
		await withDirectory(async (directory) => {
			const created = await contract(["new", "task", directory]);
			assert.equal(created.status, 0, created.output);
			const path = pathOf(directory, "input/task_");
			edit({
				directory,
				path,
				from: "## Requirement\n",
				to: "## Requirement\n\nDo it.\n",
			});
			edit({
				directory,
				path,
				from: "## Criterion\n",
				to: "## Criterion\n\nKeep it small.\n",
			});
			accept(await contract(["validate", directory]));
		});
	});

	test("edge case: refuses a task with an empty section, a second task, and a directory whose input is already there", async () => {
		await withDirectory(async (directory) => {
			const created = await contract(["new", "task", directory]);
			assert.equal(created.status, 0, created.output);
			assert.match(
				readFileSync(join(directory, pathOf(directory, "input/task_")), "utf8"),
				/\nstatus: 0\n/,
			);
			refuse(
				await contract(["validate", directory]),
				/input\/task_.*: error\.task\.requirement\.empty/,
			);
			refuse(
				await contract(["new", "task", directory]),
				/input: error\.directory\.task\.already_exists/,
			);
		});
		await withDirectory(async (directory) => {
			mkdirSync(join(directory, "input"));
			writeFileSync(join(directory, "input", "note.txt"), "text");
			refuse(
				await contract(["new", "task", directory]),
				/input: error\.directory\.input\.already_exists/,
			);
		});
		await withDirectory(async (directory) => {
			writeFileSync(join(directory, "input"), "text");
			refuse(
				await contract(["new", "task", directory]),
				/input: error\.directory\.input\.not_a_directory/,
			);
		});
	});

	test("edge case: writes one task record when two commands run at the same time", async () => {
		await withDirectory(async (directory) => {
			const runList = await Promise.all([
				contract(["new", "task", directory]),
				contract(["new", "task", directory]),
			]);
			assert.deepEqual(runList.map((run) => run.status).sort(), [0, 1]);
			assert.equal(pathListOf(directory, "input/task_").length, 1);
		});
	});
});

describe("validate an execution", { concurrency: true }, () => {
	test("happy case: accepts an execution with its evidence and shows its outcome", async () => {
		const result = await validateAfter("completed", keep);
		accept(result);
		assert.match(result.output, /execution_\w+: completed\nOutcome: completed/);
	});

	test("edge case: accepts a link to a file whose name starts with two dots, and a link that is a URL", async () => {
		await acceptEach("completed", [
			{
				name: "a file whose name starts with two dots",
				change: (directory) => {
					renameSync(
						sessionFileOf(directory),
						join(dirname(sessionFileOf(directory)), "..session.jsonl"),
					);
					applyChange(
						directory,
						editEvidence(2, {
							from: sessionLink,
							to: `file/${completedExecutionId}/..session.jsonl`,
						}),
					);
				},
			},
			{
				name: "a URL",
				change: (directory) => {
					rmSync(sessionFileOf(directory));
					applyChange(
						directory,
						editEvidence(2, {
							from: sessionLink,
							to: "https://example.com/session.jsonl",
						}),
					);
				},
			},
		]);
	});

	test("edge case: accepts a directory that the client still writes, and a command that printed nothing", async () => {
		await acceptEach("completed", [
			{
				name: "an evidence that the running execution does not list yet",
				change: (directory) => {
					const id = idOf(evidencePathOf(directory, 2));
					applyChange(
						directory,
						editExecution("ended_at: 1765095240000\n", ""),
					);
					applyChange(directory, editExecution(`  - ${id}\n`, ""));
				},
				shown: /execution_\w+: running/,
				hidden: /Outcome/,
			},
			{
				name: "a file that the running execution wrote and no evidence links yet",
				change: (directory) => {
					applyChange(
						directory,
						editExecution("ended_at: 1765095240000\n", ""),
					);
					writeFileSync(
						join(dirname(sessionFileOf(directory)), "build.log"),
						"text",
					);
				},
				shown: /execution_\w+: running/,
			},
			{
				name: "a file in output whose name starts with a dot",
				change: (directory) => {
					writeFileSync(
						join(directory, "output", `.${completedExecutionId}.md.tmp`),
						"text",
					);
				},
				shown: /Outcome: completed/,
			},
			{
				name: "a verification evidence with no content and no link",
				change: editEvidence(0, {
					from: "## Content\n\nChecked 12 files in 4ms. No fixes applied.\n",
					to: "## Content\n",
				}),
				shown: /Outcome: completed/,
			},
		]);
	});

	test("edge case: refuses an execution record and an output file that break the contract", async () => {
		await refuseEach("completed", [
			{
				name: "an execution that runs and holds an error",
				change: (directory) => {
					applyChange(
						directory,
						editExecution("ended_at: 1765095240000\n", ""),
					);
					applyChange(directory, editExecution("## Error", "## Error\n\nboom"));
				},
				reason:
					/output\/execution_.*: error\.execution\.error\.without_ended_at/,
			},
			{
				name: "an exit code of 256",
				change: editEvidence(0, { from: "exit_code: 0", to: "exit_code: 256" }),
				reason:
					/output\/evidence_.*: error\.evidence\.verification\.too_big \{"path":"verification.exit_code"\}/,
			},
			{
				name: "an evidence list that is not in the order of the ids",
				change: (directory) => {
					const first = idOf(evidencePathOf(directory, 0));
					const second = idOf(evidencePathOf(directory, 1));
					applyChange(
						directory,
						editExecution(
							`  - ${first}\n  - ${second}\n`,
							`  - ${second}\n  - ${first}\n`,
						),
					);
				},
				reason:
					/output\/execution_.*: error\.execution\.evidence\.out_of_order/,
			},
			{
				name: "output that is a file",
				change: (directory) => {
					rmSync(join(directory, "output"), { recursive: true });
					writeFileSync(join(directory, "output"), "text");
				},
				reason: /output: error\.directory\.output\.not_a_directory/,
			},
			{
				name: "output that is a symbolic link",
				change: (directory) => {
					renameSync(join(directory, "output"), join(directory, "elsewhere"));
					symlinkSync(join(directory, "elsewhere"), join(directory, "output"));
				},
				reason: /output: error\.directory\.output\.symbolic_link/,
			},
			{
				name: "output/file that is a file",
				change: (directory) => {
					rmSync(join(directory, "output", "file"), { recursive: true });
					writeFileSync(join(directory, "output", "file"), "text");
				},
				reason: /output\/file: error\.directory\.file\.not_a_directory/,
			},
			{
				name: "a file of an ended execution that no evidence links",
				change: (directory) => {
					writeFileSync(
						join(dirname(sessionFileOf(directory)), "build.log"),
						"text",
					);
				},
				reason:
					/output\/file\/execution_\w+\/build\.log: error\.directory\.file\.unlinked/,
			},
			{
				name: "a file under output/file outside the directory of an execution",
				change: (directory) => {
					applyChange(
						directory,
						editExecution("ended_at: 1765095240000\n", ""),
					);
					writeFileSync(join(directory, "output", "file", "build.log"), "x");
				},
				reason: /output\/file\/build\.log: error\.directory\.file\.unlinked/,
			},
			{
				name: "a symbolic link under output/file that no evidence links",
				change: (directory) => {
					symlinkSync("/etc/hosts", join(directory, "output", "file", "leak"));
				},
				reason: /output\/file\/leak: error\.directory\.file\.symbolic_link/,
			},
			{
				name: "an execution of another task",
				change: (directory) => {
					const id = idOf(pathOf(directory, "input/task_"));
					applyChange(
						directory,
						editExecution(`task_id: ${id}`, `task_id: ${otherId(id)}`),
					);
				},
				reason: /output\/execution_.*: error\.execution\.task_id\.mismatch/,
			},
			{
				name: "an end before the start",
				change: editExecution(
					"ended_at: 1765095240000",
					"ended_at: 1765000000000",
				),
				reason:
					/output\/execution_.*: error\.execution\.ended_at\.before_started_at/,
			},
			{
				name: "a missing error section",
				change: editExecution("## Error", ""),
				reason:
					/output\/execution_.*: error\.execution\.error\.missing_section/,
			},
			{
				name: "a record path that is a directory",
				change: (directory) => {
					mkdirSync(
						join(
							directory,
							"output",
							"execution_01M97XEYRDEXXFFW2QQCVZ46F9.md",
						),
					);
				},
				reason:
					/output\/execution_01M97XEYRDEXXFFW2QQCVZ46F9.md: error\.directory\.record\.not_a_file/,
			},
			{
				name: "a file that is no record",
				change: (directory) => {
					writeFileSync(join(directory, "output", "note.txt"), "text");
				},
				reason: /output\/note.txt: error\.directory\.output\.unknown_file/,
			},
		]);
	});

	test("edge case: refuses an evidence that does not belong to its execution", async () => {
		await refuseEach("completed", [
			{
				name: "an evidence id with no record",
				change: (directory) => {
					const id = idOf(pathOf(directory, "output/evidence_"));
					applyChange(
						directory,
						editExecution(`  - ${id}\n`, `  - ${otherId(id)}\n`),
					);
				},
				reason:
					/output\/execution_.*: error\.execution\.evidence\.missing_record/,
			},
			{
				name: "an evidence that the execution does not list",
				change: (directory) => {
					const id = idOf(evidencePathOf(directory, 2));
					applyChange(directory, editExecution(`  - ${id}\n`, ""));
				},
				reason: /output\/execution_.*: error\.execution\.evidence\.unlisted/,
			},
			{
				name: "an evidence id that the execution lists twice",
				change: (directory) => {
					const id = idOf(pathOf(directory, "output/evidence_"));
					applyChange(
						directory,
						editExecution(`  - ${id}\n`, `  - ${id}\n  - ${id}\n`),
					);
				},
				reason:
					/output\/execution_.*: error\.execution\.evidence\.duplicated_id/,
			},
			{
				name: "an evidence of another execution",
				change: (directory) => {
					const id = idOf(pathOf(directory, "output/execution_"));
					applyChange(
						directory,
						editEvidence(0, {
							from: `execution_id: ${id}`,
							to: `execution_id: ${otherId(id)}`,
						}),
					);
				},
				reason: /output\/evidence_.*: error\.evidence\.execution_id\.unknown/,
			},
			{
				name: "an evidence without an execution",
				change: (directory) => {
					rmSync(join(directory, pathOf(directory, "output/execution_")));
				},
				reason: /output\/evidence_.*: error\.evidence\.execution_id\.unknown/,
			},
			{
				name: "a verification of a command that the task does not hold",
				change: editEvidence(0, {
					from: "command: pnpm run check",
					to: "command: make",
				}),
				reason:
					/output\/evidence_.*: error\.evidence\.verification\.unknown_command/,
			},
			{
				name: "two verifications of one command in one execution",
				change: (directory) => {
					const path = pathOf(directory, "output/evidence_");
					const id = idOf(path);
					const copyId = otherId(evidencePathOf(directory, 2).slice(7, -3));
					const copy = `output/${copyId}.md`;
					cpSync(join(directory, path), join(directory, copy));
					edit({ directory, path: copy, from: id, to: copyId });
					applyChange(
						directory,
						editExecution("evidence:\n", `evidence:\n  - ${copyId}\n`),
					);
				},
				reason:
					/output\/evidence_.*: error\.evidence\.verification\.duplicated_command/,
			},
		]);
	});

	test("edge case: refuses an evidence whose link or content breaks the contract", async () => {
		const linkReason =
			/output\/evidence_.*: error\.evidence\.link\.malformed_pattern/;
		const symbolicLinkReason =
			/output\/evidence_.*: error\.evidence\.link\.symbolic_link/;
		await refuseEach("completed", [
			{
				name: "no link and an empty content",
				change: editEvidence(2, { from: `link: ${sessionLink}\n`, to: "" }),
				reason:
					/output\/evidence_.*: error\.evidence\.content\.missing_without_link/,
			},
			{
				name: "a link to a file that does not exist",
				change: editEvidence(2, {
					from: sessionLink,
					to: `file/${completedExecutionId}/missing.jsonl`,
				}),
				reason: /output\/evidence_.*: error\.evidence\.link\.missing_file/,
			},
			{
				name: "a link to a path outside the file directory",
				change: editEvidence(2, {
					from: sessionLink,
					to: "file/../../input/secret",
				}),
				reason:
					/output\/evidence_.*: error\.evidence\.link\.outside_file_directory/,
			},
			{
				name: "the link ftp://example.com/session.jsonl",
				change: editEvidence(2, {
					from: sessionLink,
					to: "ftp://example.com/session.jsonl",
				}),
				reason: linkReason,
			},
			{
				name: "the link javascript:alert(1)",
				change: editEvidence(2, {
					from: sessionLink,
					to: "javascript:alert(1)",
				}),
				reason: linkReason,
			},
			{
				name: "a link with a user name and a password",
				change: editEvidence(2, {
					from: sessionLink,
					to: "https://user:secret@example.com/session.jsonl",
				}),
				reason: /output\/evidence_.*: error\.evidence\.link\.credential_in_url/,
			},
			{
				name: "a link with a password after an empty host",
				change: editEvidence(2, {
					from: sessionLink,
					to: "https:///user:secret@example.com/session.jsonl",
				}),
				reason: linkReason,
			},
			{
				name: "a link with a slash at the end",
				change: editEvidence(2, { from: sessionLink, to: `${sessionLink}/` }),
				reason: linkReason,
			},
			{
				name: "a link that goes up after a directory",
				change: editEvidence(2, {
					from: sessionLink,
					to: `file/${completedExecutionId}/door/../session.jsonl`,
				}),
				reason:
					/output\/evidence_.*: error\.evidence\.link\.outside_file_directory/,
			},
			{
				name: "a link of 5000 characters",
				change: editEvidence(2, {
					from: sessionLink,
					to: `file/${completedExecutionId}/${"a".repeat(5000)}`,
				}),
				reason: /output\/evidence_.*: error\.evidence\.link\.missing_file/,
			},
			{
				name: "a link to a file outside the directory of its execution",
				change: (directory) => {
					writeFileSync(join(directory, "output", "file", "shared.txt"), "x");
					applyChange(
						directory,
						editEvidence(2, { from: sessionLink, to: "file/shared.txt" }),
					);
				},
				reason:
					/output\/evidence_.*: error\.evidence\.link\.outside_execution_directory/,
			},
			{
				name: "a link to a symbolic link",
				change: (directory) => {
					const file = sessionFileOf(directory);
					rmSync(file);
					symlinkSync("/etc/hosts", file);
				},
				reason: symbolicLinkReason,
			},
			{
				name: "a link through a directory that is a symbolic link",
				change: (directory) => {
					const file = join(directory, "output", "file");
					cpSync(file, join(directory, "elsewhere"), { recursive: true });
					rmSync(file, { recursive: true });
					symlinkSync(join(directory, "elsewhere"), file);
				},
				reason: symbolicLinkReason,
			},
		]);
	});
});

const thirdExecutionId = "execution_01M981GB8XVZ5VE0P64ZNP9VR4";

const afterCompletedReason =
	/output\/execution_01M981GB8WVZ5VE0P64ZNP9VR4\.md: error\.directory\.execution\.after_completed/;

const completeFirstExecution = (directory: string): void => {
	edit({
		directory,
		path: evidencePathOf(directory, 1),
		from: "exit_code: 1",
		to: "exit_code: 0",
	});
};

describe("validate several executions", { concurrency: true }, () => {
	test("happy case: accepts two executions and takes the outcome of the last one", async () => {
		const result = await validateAfter("retried", keep);
		accept(result);
		assert.match(
			result.output,
			/execution_\w+: blocked\nexecution_\w+: completed\nOutcome: completed/,
		);
	});

	test("edge case: has no outcome while the last execution runs", async () => {
		await acceptEach("retried", [
			{
				name: "the last execution runs",
				change: (directory) => {
					const path = pathListOf(directory, "output/execution_")[1] ?? "";
					edit({ directory, path, from: "ended_at: 1765098600000\n", to: "" });
				},
				shown: /execution_\w+: blocked\nexecution_\w+: running/,
				hidden: /Outcome/,
			},
		]);
	});

	test("edge case: refuses executions that run or overlap out of order, and an evidence that belongs to two of them", async () => {
		await refuseEach("retried", [
			{
				name: "two executions that run",
				change: (directory) => {
					const pathList = pathListOf(directory, "output/execution_");
					edit({
						directory,
						path: pathList[0] ?? "",
						from: "ended_at: 1765095240000\n",
						to: "",
					});
					edit({
						directory,
						path: pathList[1] ?? "",
						from: "ended_at: 1765098600000\n",
						to: "",
					});
				},
				reason:
					/output: error\.directory\.execution\.multiple_running \{"count":2\}/,
			},
			{
				name: "a first execution that still runs after the last one ended",
				change: (directory) => {
					edit({
						directory,
						path: pathListOf(directory, "output/execution_")[0] ?? "",
						from: "ended_at: 1765095240000\n",
						to: "",
					});
				},
				reason:
					/output\/execution_.*: error\.directory\.execution\.running_not_last/,
			},
			{
				name: "a second execution that starts before the first one ends",
				change: (directory) => {
					edit({
						directory,
						path: pathListOf(directory, "output/execution_")[1] ?? "",
						from: "started_at: 1765098000000",
						to: "started_at: 1765094500000",
					});
				},
				reason:
					/output\/execution_.*: error\.execution\.started_at\.before_previous_end/,
			},
			{
				name: "an evidence that links a file of the other execution",
				change: (directory) => {
					const pathList = pathListOf(directory, "output/execution_");
					edit({
						directory,
						path: pathListOf(directory, "output/evidence_").at(-1) ?? "",
						from: `file/${idOf(pathList[1] ?? "")}/`,
						to: `file/${idOf(pathList[0] ?? "")}/`,
					});
				},
				reason:
					/output\/evidence_.*: error\.evidence\.link\.outside_execution_directory/,
			},
			{
				name: "an evidence that two executions list",
				change: (directory) => {
					const pathList = pathListOf(directory, "output/execution_");
					const id = idOf(pathOf(directory, "output/evidence_"));
					edit({
						directory,
						path: pathList[1] ?? "",
						from: "evidence:\n",
						to: `evidence:\n  - ${id}\n`,
					});
				},
				reason:
					/output\/execution_.*: error\.execution\.evidence\.belongs_to_other/,
			},
		]);
	});

	test("edge case: refuses an execution after a completed one", async () => {
		await refuseEach("retried", [
			{
				name: "a blocked execution after a completed one",
				change: (directory) => {
					completeFirstExecution(directory);
					edit({
						directory,
						path: evidencePathOf(directory, 4),
						from: "exit_code: 0",
						to: "exit_code: 1",
					});
				},
				reason: afterCompletedReason,
			},
			{
				name: "a running execution after a completed one",
				change: (directory) => {
					completeFirstExecution(directory);
					edit({
						directory,
						path: pathListOf(directory, "output/execution_")[1] ?? "",
						from: "ended_at: 1765098600000\n",
						to: "",
					});
				},
				reason: afterCompletedReason,
			},
			{
				name: "a completed execution after a completed one",
				change: completeFirstExecution,
				reason: afterCompletedReason,
			},
			{
				name: "each of two executions after a completed one",
				change: (directory) => {
					completeFirstExecution(directory);
					writeFileSync(
						join(directory, `output/${thirdExecutionId}.md`),
						[
							"---",
							"version: 1",
							`id: ${thirdExecutionId}`,
							"task_id: task_01M981GB8RE1MZAT152CFPM7ZZ",
							"started_at: 1765098700000",
							"ended_at: 1765098800000",
							"evidence: []",
							"---",
							"",
							"## Error",
							"",
						].join("\n"),
					);
				},
				reason: new RegExp(
					`${afterCompletedReason.source}\noutput/${thirdExecutionId}\\.md: error\\.directory\\.execution\\.after_completed`,
				),
			},
		]);
	});
});

describe("outcome", { concurrency: true }, () => {
	test("happy case: is completed when each command has a verification with exit code 0", async () => {
		const result = await validateAfter("completed", keep);
		accept(result);
		assert.match(result.output, /Outcome: completed/);
	});

	test("edge case: is blocked when a command failed, a command has no evidence, or the error section holds text", async () => {
		await Promise.all([
			acceptEach("blocked", [
				{
					name: "one command exited with another code",
					change: keep,
					shown: /Outcome: blocked/,
				},
			]),
			acceptEach("completed", [
				{
					name: "one command has no evidence",
					change: (directory) => {
						const path = evidencePathOf(directory, 1);
						applyChange(directory, editExecution(`  - ${idOf(path)}\n`, ""));
						rmSync(join(directory, path));
					},
					shown: /Outcome: blocked/,
				},
				{
					name: "the error section is not empty",
					change: editExecution(
						"## Error",
						"## Error\n\nError: the model request failed",
					),
					shown: /Outcome: blocked/,
				},
			]),
		]);
	});

	test("edge case: is absent while the execution runs", async () => {
		await acceptEach("completed", [
			{
				name: "the execution runs",
				change: editExecution("ended_at: 1765095240000\n", ""),
				hidden: /Outcome/,
			},
		]);
	});

	test("edge case: is completed with an empty verification list and an empty error", async () => {
		await acceptEach("available", [
			{
				name: "an empty verification list and an empty error",
				change: (directory) => {
					const id = idOf(pathOf(directory, "input/task_"));
					applyChange(directory, editTask(verification, "verification: []"));
					mkdirSync(join(directory, "output"));
					writeFileSync(
						join(directory, "output", `${executionId}.md`),
						[
							"---",
							"version: 1",
							`id: ${executionId}`,
							`task_id: ${id}`,
							"started_at: 1765094400000",
							"ended_at: 1765095240000",
							"evidence: []",
							"---",
							"",
							"## Error",
							"",
						].join("\n"),
					);
				},
				shown: /Outcome: completed/,
			},
		]);
	});
});
