import {
	mkdirSync,
	readdirSync,
	readFileSync,
	renameSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import {
	accept,
	acceptEach,
	address,
	applyChange,
	editTask,
	exampleDirectory,
	executionId,
	idOf,
	keep,
	otherId,
	pathOf,
	type RecordEdit,
	recordFile,
	refuseEach,
	runtimeFile,
	runtimePathOf,
	validateAfter,
	verification,
	writeRuntime,
} from "./support/contract.ts";

const taskIdLine = "id: task_01M97XEYRA9D1B7D0JV2Y94545";
const nameLine = "name: Add a health endpoint";
const githubRepositoryKeyText = "  github.repository: ";
const githubRepositoryLine = `${githubRepositoryKeyText}git@github.com:kanthorlabs/example.git#main`;
const annotationLine = '  issue: "12"';

const editRuntime = (from: string, to: string): RecordEdit => ({
	...editTask(from, to),
	file: runtimeFile,
});

const taskDirectoryOf = (directory: string): string =>
	join(directory, dirname(pathOf(directory, "task")));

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
				change: editRuntime('"status": 1', '"status": -3'),
				shown: /task_\w+: discarded\n$/,
			},
			{
				name: "an empty verification list",
				change: editTask(verification, "verification: []"),
			},
			{
				name: "a code fence in the last section that the end of the file closes",
				change: editTask(
					"keep their behaviour.",
					"keep their behaviour.\n\n```\nlet a = 1;",
				),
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
			...[pathOf, runtimePathOf].flatMap((fileOf) => [
				{
					name: `a byte order mark at the start of the file, with ${fileOf.name}`,
					change: {
						alter: (directory: string) => {
							const file = join(directory, fileOf(directory, "task"));
							writeFileSync(file, `\uFEFF${readFileSync(file, "utf8")}`);
						},
					},
				},
				{
					name: `a file with CRLF line endings, with ${fileOf.name}`,
					change: {
						alter: (directory: string) => {
							const file = join(directory, fileOf(directory, "task"));
							writeFileSync(
								file,
								readFileSync(file, "utf8").replaceAll("\n", "\r\n"),
							);
						},
					},
				},
			]),
			{
				name: "a status in another form of the same integer",
				change: editRuntime('"status": 1', '"status": 1.0'),
				shown: /task_\w+: available\n$/,
			},
			{
				name: "a runtime file on one line",
				change: writeRuntime('{"version": 1, "status": 1, "message": []}'),
			},
			{
				name: "a runtime file with the status before the version",
				change: writeRuntime('{ "message": [], "status": 1, "version": 1 }\n'),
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
				change: editTask(nameLine, "name: '  Add a health endpoint  '"),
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
			...[
				"ssh://git@github.com/kanthorlabs/example#main",
				"ssh://github.com/kanthorlabs/example.git#epic",
				"ssh://git@github.com:22/kanthorlabs/example.git#v1.0.0",
				"github.com:kanthorlabs/example.git#main",
			].map((value) => ({
				name: `a github.repository ${value}`,
				change: editTask(
					githubRepositoryLine,
					`${githubRepositoryKeyText}${value}`,
				),
			})),
			{
				name: "an annotation of a key with a prefix and a value of 200 characters",
				change: editTask(
					annotationLine,
					`  kanthord.io/alias: '${"a".repeat(200)}'`,
				),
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
				name: "an id that differs from the name of the record directory",
				change: {
					alter: (directory: string) => {
						const id = idOf(pathOf(directory, "task"));
						renameSync(
							join(directory, "task", id),
							join(directory, "task", otherId(id)),
						);
					},
				},
				reason:
					/task\/task_\w+\/record\.md: error\.task\.id\.directory_name_mismatch/,
			},
			{
				name: "a carriage return with no line feed after it",
				change: editTask(
					"The endpoint needs no token.",
					"The endpoint\rneeds no token.",
				),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.file\.carriage_return/,
			},
			{
				name: "a key that appears twice",
				change: editTask(nameLine, `${nameLine}\n${nameLine}`),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.frontmatter\.malformed \{"reason":"Map keys must be unique/,
			},
			{
				name: "a missing section",
				change: editTask("## Criterion", "Criterion"),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.criterion\.missing_section/,
			},
			{
				name: "an unknown section",
				change: editTask("## Criterion", "## Note\n\nText.\n\n## Criterion"),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.section\.unknown \{"heading":"Note"\}/,
			},
			{
				name: "a section out of order",
				change: {
					alter: (directory: string) => {
						applyChange(directory, editTask("## Requirement", "## Swap"));
						applyChange(directory, editTask("## Criterion", "## Requirement"));
						applyChange(directory, editTask("## Swap", "## Criterion"));
					},
				},
				reason:
					/task\/task_\w+\/record\.md: error\.task\.section\.out_of_order/,
			},
			{
				name: "text before the first section",
				change: editTask("## Requirement", "Some text.\n\n## Requirement"),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.body\.text_before_section/,
			},
			{
				name: "a NUL character in a section",
				change: editTask(
					"The endpoint needs no token.",
					"The endpoint\u0000needs no token.",
				),
				reason: /task\/task_\w+\/record\.md: error\.task\.file\.null_character/,
			},
			{
				name: "a code fence that is not closed before the next section",
				change: editTask("## Criterion", "```\nlet a = 1;\n\n## Criterion"),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.criterion\.missing_section\n.*task\/task_\w+\/record\.md: error\.task\.requirement\.unclosed_block/,
			},
			{
				name: "a section heading that is inline code",
				change: editTask("## Criterion", "## `Criterion`"),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.section\.malformed_heading \{"heading":"Criterion"\}/,
			},
			{
				name: "a section heading in the setext form",
				change: editTask("## Criterion", "Criterion\n---"),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.section\.malformed_heading \{"heading":"Criterion"\}/,
			},
		]);
	});

	test("edge case: accepts a root with a name that the layout ignores, and with an empty table", async () => {
		await acceptEach("available", [
			{
				name: "a file and a directory in the root that the layout does not know",
				change: {
					alter: (directory: string) => {
						writeFileSync(join(directory, "note.txt"), "text");
						mkdirSync(join(directory, "cache", "task_1"), { recursive: true });
					},
				},
			},
			{
				name: "a record directory under a name that starts with a dot",
				change: {
					alter: (directory: string) => {
						mkdirSync(
							join(directory, "task", ".task_01M97XEYRA9D1B7D0JV2Y94546"),
						);
					},
				},
			},
			{
				name: "a file in a table directory whose name starts with a dot",
				change: {
					alter: (directory: string) => {
						writeFileSync(join(directory, "task", ".DS_Store"), "text");
					},
				},
			},
			{
				name: "a file in a record directory whose name starts with a dot",
				change: {
					alter: (directory: string) => {
						const recordDirectory = dirname(pathOf(directory, "task"));
						writeFileSync(
							join(directory, recordDirectory, `.${recordFile}.tmp`),
							"text",
						);
						writeFileSync(
							join(directory, recordDirectory, `.${runtimeFile}.tmp`),
							"text",
						);
					},
				},
			},
			{
				name: "an execution table and an evidence table with no record",
				change: {
					alter: (directory: string) => {
						mkdirSync(join(directory, "execution"));
						mkdirSync(join(directory, "evidence"));
					},
				},
				shown: /task_\w+: available\n$/,
			},
		]);
	});

	test("edge case: refuses a root that breaks the layout", async () => {
		await refuseEach("available", [
			{
				name: "no task table",
				change: {
					alter: (directory: string) => {
						rmSync(join(directory, "task"), { recursive: true });
					},
				},
				reason: /^task: error\.directory\.task\.missing\n$/,
			},
			{
				name: "a task table with no task",
				change: {
					alter: (directory: string) => {
						rmSync(taskDirectoryOf(directory), { recursive: true });
					},
				},
				reason: /^task: error\.directory\.task\.missing\n$/,
			},
			{
				name: "a task table that is a file",
				change: {
					alter: (directory: string) => {
						rmSync(join(directory, "task"), { recursive: true });
						writeFileSync(join(directory, "task"), "text");
					},
				},
				reason: /^task: error\.directory\.task\.not_a_directory\n$/,
			},
			{
				name: "a task table that is a symbolic link",
				change: {
					alter: (directory: string) => {
						renameSync(join(directory, "task"), join(directory, "elsewhere"));
						symlinkSync(join(directory, "elsewhere"), join(directory, "task"));
					},
				},
				reason: /^task: error\.directory\.task\.symbolic_link\n$/,
			},
			{
				name: "a task table whose name is in another case",
				change: {
					alter: (directory: string) => {
						renameSync(join(directory, "task"), join(directory, "task.tmp"));
						renameSync(join(directory, "task.tmp"), join(directory, "TASK"));
					},
				},
				reason: /^task: error\.directory\.task\.missing\n$/,
			},
			{
				name: "a record file and a runtime file whose names are in another case",
				change: {
					alter: (directory: string) => {
						const recordDirectory = taskDirectoryOf(directory);
						for (const [from, to] of [
							[recordFile, "RECORD.md"],
							[runtimeFile, "RUNTIME.json"],
						]) {
							renameSync(
								join(recordDirectory, from),
								join(recordDirectory, "x"),
							);
							renameSync(join(recordDirectory, "x"), join(recordDirectory, to));
						}
					},
				},
				reason:
					/^task\/task_\w+\/RECORD\.md: error\.directory\.record\.unknown_name\ntask\/task_\w+\/RUNTIME\.json: error\.directory\.record\.unknown_name\ntask\/task_\w+\/record\.md: error\.directory\.record\.missing\ntask\/task_\w+\/runtime\.json: error\.directory\.runtime\.missing\n$/,
			},
			{
				name: "a name in the task table that holds a line feed",
				change: {
					alter: (directory: string) => {
						writeFileSync(
							join(directory, "task", "note\ntask_x: available"),
							"text",
						);
					},
				},
				reason:
					/^task\/note\\u000atask_x: available: error\.directory\.task\.unknown_name\n$/,
			},
			{
				name: "a file in the task table",
				change: {
					alter: (directory: string) => {
						writeFileSync(join(directory, "task", "note.txt"), "text");
					},
				},
				reason: /task\/note\.txt: error\.directory\.task\.unknown_name/,
			},
			{
				name: "a record directory of another table in the task table",
				change: {
					alter: (directory: string) => {
						mkdirSync(join(directory, "task", executionId));
					},
				},
				reason: /task\/execution_\w+: error\.directory\.task\.unknown_name/,
			},
			{
				name: "a record directory that is a file",
				change: {
					alter: (directory: string) => {
						const recordDirectory = taskDirectoryOf(directory);
						rmSync(recordDirectory, { recursive: true });
						writeFileSync(recordDirectory, "text");
					},
				},
				reason: /task\/task_\w+: error\.directory\.record\.not_a_directory/,
			},
			{
				name: "a record directory that is a symbolic link",
				change: {
					alter: (directory: string) => {
						const recordDirectory = taskDirectoryOf(directory);
						renameSync(recordDirectory, join(directory, "elsewhere"));
						symlinkSync(join(directory, "elsewhere"), recordDirectory);
					},
				},
				reason: /task\/task_\w+: error\.directory\.record\.symbolic_link/,
			},
			{
				name: "a name in a record directory that the layout does not hold",
				change: {
					alter: (directory: string) => {
						writeFileSync(join(taskDirectoryOf(directory), "note.txt"), "x");
						mkdirSync(join(taskDirectoryOf(directory), "file"));
					},
				},
				reason:
					/task\/task_\w+\/file: error\.directory\.record\.unknown_name\ntask\/task_\w+\/note\.txt: error\.directory\.record\.unknown_name/,
			},
			{
				name: "a record directory with no record file",
				change: {
					alter: (directory: string) => {
						rmSync(join(directory, pathOf(directory, "task")));
					},
				},
				reason: /task\/task_\w+\/record\.md: error\.directory\.record\.missing/,
			},
			{
				name: "a record file that is a directory",
				change: {
					alter: (directory: string) => {
						const path = join(directory, pathOf(directory, "task"));
						rmSync(path);
						mkdirSync(path);
					},
				},
				reason:
					/task\/task_\w+\/record\.md: error\.directory\.record\.not_a_file/,
			},
			{
				name: "a record file that is a symbolic link",
				change: {
					alter: (directory: string) => {
						const path = join(directory, pathOf(directory, "task"));
						renameSync(path, join(directory, "elsewhere.md"));
						symlinkSync(join(directory, "elsewhere.md"), path);
					},
				},
				reason:
					/task\/task_\w+\/record\.md: error\.directory\.record\.not_a_file/,
			},
			{
				name: "a task with no runtime file",
				change: {
					alter: (directory: string) => {
						rmSync(join(directory, runtimePathOf(directory)));
					},
				},
				reason:
					/task\/task_\w+\/runtime\.json: error\.directory\.runtime\.missing/,
			},
			{
				name: "a runtime file that is a directory",
				change: {
					alter: (directory: string) => {
						const path = join(directory, runtimePathOf(directory));
						rmSync(path);
						mkdirSync(path);
					},
				},
				reason:
					/task\/task_\w+\/runtime\.json: error\.directory\.runtime\.not_a_file/,
			},
		]);
	});

	test("edge case: refuses a runtime file that breaks the format", async () => {
		const runtimeFilePattern = "task/task_\\w+/runtime\\.json";
		const reasonByText = {
			"": "error\\.task\\.runtime\\.malformed",
			"status: 1": "error\\.task\\.runtime\\.malformed",
			"[1]": "error\\.task\\.runtime\\.malformed",
			"1": "error\\.task\\.runtime\\.malformed",
			'{"version": 1, "status": 1, "message": [],}':
				"error\\.task\\.runtime\\.malformed",
			'{"version": 1, "status": 1, "message": [], "status": 3}':
				'error\\.task\\.runtime\\.malformed \\{"reason":"Map keys must be unique"\\}',
			'{"version": 1, "message": []}': "error\\.task\\.status\\.missing",
			'{"version": 1, "status": 1}':
				'error\\.task\\.message\\.missing \\{"path":"message"\\}\n$',
			'{"version": 1, "status": 1, "message": null}':
				'error\\.task\\.message\\.empty \\{"path":"message"\\}\n$',
			'{"version": 1, "status": 1, "message": {}}':
				'error\\.task\\.message\\.invalid_type \\{"path":"message"\\}\n$',
			'{"version": 1, "status": null, "message": []}':
				"error\\.task\\.status\\.unknown_value",
			'{"version": 1, "status": 4, "message": []}':
				"error\\.task\\.status\\.unknown_value",
			'{"version": 1, "status": 0.5, "message": []}':
				"error\\.task\\.status\\.unknown_value",
			'{"version": 1, "status": "1", "message": []}':
				"error\\.task\\.status\\.unknown_value",
			'{"version": 1, "status": "available", "message": []}':
				"error\\.task\\.status\\.unknown_value",
			'{"version": 2, "status": 1, "message": []}':
				"error\\.task\\.version\\.unsupported",
			'{"status": 1, "message": []}': "error\\.task\\.version\\.unsupported",
			'{"version": 1, "status": 1, "message": [], "lease": 1}':
				'error\\.task\\.column\\.unknown \\{"column":"lease"\\}',
			'{"version": 1, "status": 1, "message": [], "id": "task_01M97XEYRA9D1B7D0JV2Y94545"}':
				'error\\.task\\.column\\.unknown \\{"column":"id"\\}',
			'{"version": 1, "status": 1, "message": [], "__proto__": 1}':
				'error\\.task\\.column\\.unknown \\{"column":"__proto__"\\}',
			'{"version": 1, "status": 1, "message": [], "a\u0085b": 1}':
				'error\\.task\\.column\\.unknown \\{"column":"a\\\\u0085b"\\}\n$',
			'{"a\u2028b": x}':
				"error\\.task\\.runtime\\.malformed [^\\u2028]*\\\\u2028b",
		};
		await refuseEach(
			"available",
			Object.entries(reasonByText).map(([text, reason]) => ({
				name: `the runtime file ${JSON.stringify(text)}`,
				change: writeRuntime(text),
				reason: new RegExp(`^${runtimeFilePattern}: ${reason}`),
			})),
		);
	});

	test("edge case: refuses a column that breaks the schema", async () => {
		await refuseEach("available", [
			{
				name: "an id of another entity",
				change: editTask("id: task_", "id: job_"),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.id\.malformed_pattern/,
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
				reason:
					/task\/task_\w+\/record\.md: error\.task\.id\.malformed_pattern/,
			})),
			{
				name: "an unknown column",
				change: editTask(nameLine, `${nameLine}\npriority: 1`),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.column\.unknown \{"column":"priority"\}/,
			},
			{
				name: "a missing column",
				change: editTask("name: Add a health endpoint\n", ""),
				reason: /task\/task_\w+\/record\.md: error\.task\.name\.missing/,
			},
			{
				name: "a column of the wrong type",
				change: editTask(nameLine, "name: 12"),
				reason: /task\/task_\w+\/record\.md: error\.task\.name\.invalid_type/,
			},
			{
				name: "the status in the record file",
				change: editTask(nameLine, `${nameLine}\nstatus: 1`),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.column\.unknown \{"column":"status"\}/,
			},
			{
				name: "another version",
				change: editTask("version: 1", "version: 2"),
				reason: /task\/task_\w+\/record\.md: error\.task\.version\.unsupported/,
			},
			{
				name: "the same command twice",
				change: editTask("  - pnpm run test:health", "  - pnpm run check"),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.verification\.duplicated_command/,
			},
			{
				name: "a name of one space",
				change: editTask(nameLine, "name: ' '"),
				reason: /task\/task_\w+\/record\.md: error\.task\.name\.too_small/,
			},
			{
				name: "a name with a carriage return",
				change: editTask(nameLine, 'name: "a\\rb"'),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.name\.not_single_line/,
			},
			{
				name: "a name with a tab",
				change: editTask(nameLine, 'name: "a\\tb"'),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.name\.control_character/,
			},
			{
				name: "a name with a C1 control character",
				change: editTask(nameLine, 'name: "a\\x9bb"'),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.name\.control_character/,
			},
			{
				name: "the same command twice, one of them with a space at the end",
				change: editTask("  - pnpm run test:health", "  - 'pnpm run check '"),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.verification\.duplicated_command/,
			},
			{
				name: "an external with a user name and a password",
				change: editTask(
					"https://github.com/kanthorlabs/example/issues/12",
					"https://user:secret@jira.example.com/browse/K-1",
				),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.externals\.credential_in_url \{"path":"externals.github.issue"\}/,
			},
			{
				name: "an external with a password after an empty host",
				change: editTask(
					"https://github.com/kanthorlabs/example/issues/12",
					"https:///user:secret@jira.example.com/browse/K-1",
				),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.externals\.not_web_url/,
			},
			{
				name: "an external with no slash after the protocol",
				change: editTask(
					"https://github.com/kanthorlabs/example/issues/12",
					"'https:example.com'",
				),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.externals\.not_web_url/,
			},
			...[
				"https://github.com/kanthorlabs/example#main",
				"git@github.com:kanthorlabs/example/extra.git#main",
				"git@gitlab.com:kanthorlabs/example.git#main",
				"git@github.com:kanthorlabs/..#main",
				"git@github.com:kanthorlabs/example.git",
				"git@github.com:kanthorlabs/example.git#",
				"git@github.com:kanthorlabs/example.git#a..b",
				"ssh://git@github.com:2222/kanthorlabs/example.git#main",
				"ssh://person@github.com/kanthorlabs/example.git#main",
				"git@kanthorlabs.github.com:kanthorlabs/example.git#main",
			].map((value) => ({
				name: `the github.repository ${value}`,
				change: editTask(
					githubRepositoryLine,
					`${githubRepositoryKeyText}${value}`,
				),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.externals\.malformed_github_repository \{"path":"externals.github.repository"\}/,
			})),
			{
				name: "a github.repository with a token",
				change: editTask(
					githubRepositoryLine,
					`${githubRepositoryKeyText}https://ghp_token@github.com/kanthorlabs/example.git#main`,
				),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.externals\.credential_in_url \{"path":"externals.github.repository"\}/,
			},
			{
				name: "an annotation value on two lines",
				change: editTask(annotationLine, '  issue: "1\\n2"'),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.annotation\.not_single_line \{"path":"annotation.issue"\}/,
			},
			{
				name: "an empty annotation value",
				change: editTask(annotationLine, '  issue: " "'),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.annotation\.too_small \{"path":"annotation.issue"\}/,
			},
			{
				name: "an annotation key that starts with a dash",
				change: editTask(annotationLine, '  -issue: "12"'),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.annotation\.malformed_key/,
			},
			{
				name: "an external key that is __proto__",
				change: editTask("  github.issue: ", "  __proto__: "),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.externals\.malformed_key \{"path":"externals.__proto__"\}/,
			},
			{
				name: "an external that is not an http or https URL",
				change: editTask(
					"https://github.com/kanthorlabs/example/issues/12",
					"javascript:alert(1)",
				),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.externals\.not_web_url \{"path":"externals.github.issue"\}/,
			},
		]);
	});

	test("edge case: refuses a label outside the syntax of Kubernetes", async () => {
		const keyReason =
			/task\/task_\w+\/record\.md: error\.task\.label\.malformed_key/;
		const valueReason =
			/task\/task_\w+\/record\.md: error\.task\.label\.malformed_value \{"path":"label.worker"\}/;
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
				"FILE:///srv/git/example.git#main",
				"SSH://git@github.com/kanthorlabs/example.git#main",
				"HTTPS://github.com/kanthorlabs/example.git#main",
				"File:///srv/git/example.git#main",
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
					/task\/task_\w+\/record\.md: error\.task\.bindings\.unknown_key \{"path":"bindings","key":"storage"\}/,
			},
			...Object.entries(addressListByReason).flatMap(([reason, refusedList]) =>
				refusedList.map((refused) => ({
					name: `the repository binding ${refused}`,
					change: editTask(address, `'${refused}'`),
					reason: new RegExp(
						`task/task_\\w+/record\\.md: error\\.task\\.bindings\\.${reason} \\{"path":"bindings.repository"\\}`,
					),
				})),
			),
		]);
	});
});
