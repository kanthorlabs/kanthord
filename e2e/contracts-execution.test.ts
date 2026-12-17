import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
	cpSync,
	mkdirSync,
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
	applyChange,
	completedExecutionId,
	completedExecutionPath,
	completedTaskId,
	edit,
	editEvidence,
	editExecution,
	endLine,
	evidencePathOf,
	exampleModel,
	exampleRevision,
	executionId,
	fileDirectoryOf,
	fileLinkPrefix,
	idOf,
	keep,
	otherId,
	pathOf,
	recordFile,
	refuseEach,
	running,
	runtimeFile,
	validateAfter,
	workerId,
} from "./support/contract.ts";

const outputLink = `${fileLinkPrefix}output.md`;
const oddName = "a b#c?d%e \u00e9.txt";

const tableDirectoryOf = (directory: string, table: string): string =>
	table === "execution"
		? join(directory, "task", completedTaskId, "execution")
		: join(directory, completedExecutionPath, "evidence");

const outputFileOf = (directory: string): string =>
	join(fileDirectoryOf(directory), "output.md");

describe("validate an execution", { concurrency: true }, () => {
	test("happy case: accepts an execution with its evidence and shows its outcome", async () => {
		const result = await validateAfter("completed", keep);
		accept(result);
		assert.match(
			result.output,
			/task_\w+: completed\nexecution_\w+: completed\n$/,
		);
	});

	test("edge case: accepts a link to a file with an unusual name, and a link to the web or to an object store", async () => {
		await acceptEach("completed", [
			{
				name: "a file whose name starts with two dots",
				change: {
					alter: (directory: string) => {
						renameSync(
							outputFileOf(directory),
							join(fileDirectoryOf(directory), "..output.md"),
						);
						applyChange(
							directory,
							editEvidence(2, {
								from: outputLink,
								to: `${fileLinkPrefix}..output.md`,
							}),
						);
					},
				},
			},
			{
				name: "a file in a directory under the file directory",
				change: {
					alter: (directory: string) => {
						mkdirSync(join(fileDirectoryOf(directory), "log"));
						renameSync(
							outputFileOf(directory),
							join(fileDirectoryOf(directory), "log", "output.md"),
						);
						applyChange(
							directory,
							editEvidence(2, {
								from: outputLink,
								to: `${fileLinkPrefix}log/output.md`,
							}),
						);
					},
				},
			},
			{
				name: "a URL",
				change: {
					alter: (directory: string) => {
						rmSync(outputFileOf(directory));
						applyChange(
							directory,
							editEvidence(2, {
								from: outputLink,
								to: "https://example.com/output.md",
							}),
						);
					},
				},
			},
			{
				name: "a file whose name holds a space, a hash, a question mark, a percent sign and a letter outside ASCII, with each of them encoded in the link",
				change: {
					alter: (directory: string) => {
						renameSync(
							outputFileOf(directory),
							join(fileDirectoryOf(directory), oddName),
						);
						applyChange(
							directory,
							editEvidence(2, {
								from: outputLink,
								to: `${fileLinkPrefix}${encodeURIComponent(oddName)}`,
							}),
						);
					},
				},
			},
			...[
				"http://example.com/output.md",
				"s3://bucket/output.md",
				"s3://bucket/run/2026/output.md?versionId=3",
				"r2://bucket/run/output.md",
			].map((link) => ({
				name: `the link ${link}`,
				change: {
					alter: (directory: string) => {
						rmSync(outputFileOf(directory));
						applyChange(
							directory,
							editEvidence(2, { from: outputLink, to: link }),
						);
					},
				},
			})),
			{
				name: "a URL and no file directory",
				change: {
					alter: (directory: string) => {
						rmSync(fileDirectoryOf(directory), { recursive: true });
						applyChange(directory, [
							editEvidence(0, {
								from: `link: ${fileLinkPrefix}verification/1.txt\n`,
								to: "",
							}),
							editEvidence(1, {
								from: `link: ${fileLinkPrefix}verification/2.txt\n`,
								to: "",
							}),
							editEvidence(2, {
								from: outputLink,
								to: "https://example.com/output.md",
							}),
						]);
					},
				},
			},
		]);
	});

	test("edge case: accepts a root that the worker still writes, and a command that printed nothing", async () => {
		await acceptEach("completed", [
			{
				name: "an evidence that the running execution does not list yet",
				change: {
					alter: (directory: string) => {
						const id = idOf(evidencePathOf(directory, 2));
						applyChange(directory, running);
						applyChange(directory, editExecution(`  - ${id}\n`, ""));
					},
				},
				shown: /task_\w+: executing\nexecution_\w+: running\n$/,
			},
			{
				name: "a file that the running execution wrote and no evidence links yet",
				change: {
					alter: (directory: string) => {
						applyChange(directory, running);
						writeFileSync(
							join(fileDirectoryOf(directory), "build.log"),
							"text",
						);
					},
				},
				shown: /execution_\w+: running/,
			},
			{
				name: "a name that starts with a dot, in the execution table, in the evidence table and in a record directory",
				change: {
					alter: (directory: string) => {
						mkdirSync(
							join(
								directory,
								"task",
								completedTaskId,
								"execution",
								`.${executionId}`,
							),
						);
						mkdirSync(
							join(
								directory,
								completedExecutionPath,
								"evidence",
								".evidence_draft",
							),
						);
						writeFileSync(
							join(directory, completedExecutionPath, ".record.md"),
							"text",
						);
					},
				},
				shown: /execution_\w+: completed/,
			},
			{
				name: "a verification evidence with no content and no link",
				change: {
					alter: (directory: string) => {
						rmSync(join(fileDirectoryOf(directory), "verification", "1.txt"));
						applyChange(
							directory,
							editEvidence(0, {
								from: `link: ${fileLinkPrefix}verification/1.txt\n`,
								to: "",
							}),
						);
					},
				},
				shown: /execution_\w+: completed/,
			},
		]);
	});

	test("edge case: refuses an execution record and a file of an execution that break the contract", async () => {
		await refuseEach("completed", [
			{
				name: "an execution that runs and holds an error",
				change: {
					alter: (directory: string) => {
						applyChange(directory, editExecution(endLine, ""));
						applyChange(
							directory,
							editExecution("## Error", "## Error\n\nboom"),
						);
					},
				},
				reason:
					/execution\/execution_\w+\/record\.md: error\.execution\.error\.without_ended_at/,
			},
			{
				name: "an execution with no worker id",
				change: editExecution(`worker_id: ${workerId}\n`, ""),
				reason:
					/execution\/execution_\w+\/record\.md: error\.execution\.worker_id\.missing \{"path":"worker_id"\}/,
			},
			...[
				workerId.replace("worker_", "agent_"),
				"worker_1",
				`${workerId}0`,
				"''",
			].map((value) => ({
				name: `a worker id ${value}`,
				change: editExecution(`worker_id: ${workerId}`, `worker_id: ${value}`),
				reason:
					/execution\/execution_\w+\/record\.md: error\.execution\.worker_id\.malformed_pattern \{"path":"worker_id"\}/,
			})),
			{
				name: "an execution with no platform",
				change: editExecution("platform: container\n", ""),
				reason:
					/execution\/execution_\w+\/record\.md: error\.execution\.platform\.missing \{"path":"platform"\}/,
			},
			...["host", "Container", "''", "1"].map((value) => ({
				name: `a platform ${value}`,
				change: editExecution("platform: container", `platform: ${value}`),
				reason:
					/execution\/execution_\w+\/record\.md: error\.execution\.platform\.(unknown_value|invalid_type) \{"path":"platform"\}/,
			})),
			{
				name: "an execution with no model",
				change: editExecution(`model: ${exampleModel}\n`, ""),
				reason:
					/execution\/execution_\w+\/record\.md: error\.execution\.model\.missing \{"path":"model"\}/,
			},
			...[
				"anthropic/claude-sonnet-5-5",
				"anthropic/claude-sonnet-5-5:fast",
				"'anthropic/claude sonnet:high'",
				"'anthropic/claude-sonnet-5-5 :high'",
				'"anthropic/claude-sonnet-5-5\\t:high"',
			].map((value) => ({
				name: `a model ${value}`,
				change: editExecution(`model: ${exampleModel}`, `model: ${value}`),
				reason:
					/execution\/execution_\w+\/record\.md: error\.execution\.model\.malformed_model \{"path":"model"\}/,
			})),
			{
				name: "an execution with no revision",
				change: editExecution(`revision: ${exampleRevision}\n`, ""),
				reason:
					/execution\/execution_\w+\/record\.md: error\.execution\.revision\.missing \{"path":"revision"\}/,
			},
			...[
				exampleRevision.slice(1),
				`${exampleRevision}0`,
				`${exampleRevision}${exampleRevision}`.slice(1, 64),
				`${exampleRevision}${exampleRevision}`.slice(0, 65),
				exampleRevision.toUpperCase(),
				`${exampleRevision}-clean`,
			].map((value) => ({
				name: `a revision ${value}`,
				change: editExecution(
					`revision: ${exampleRevision}`,
					`revision: ${value}`,
				),
				reason:
					/execution\/execution_\w+\/record\.md: error\.execution\.revision\.malformed_revision \{"path":"revision"\}/,
			})),
			{
				name: "an exit code of 256",
				change: editEvidence(0, { from: "exit_code: 0", to: "exit_code: 256" }),
				reason:
					/evidence\/evidence_\w+\/record\.md: error\.evidence\.verification\.too_big \{"path":"verification.exit_code"\}/,
			},
			{
				name: "an evidence list that is not in the order of the ids",
				change: {
					alter: (directory: string) => {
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
				},
				reason:
					/execution\/execution_\w+\/record\.md: error\.execution\.evidence\.out_of_order/,
			},
			...["execution", "evidence"].flatMap((table) => [
				{
					name: `the ${table} table that is a file`,
					change: {
						alter: (directory: string) => {
							rmSync(tableDirectoryOf(directory, table), { recursive: true });
							writeFileSync(tableDirectoryOf(directory, table), "text");
						},
					},
					reason: new RegExp(
						`${table}: error\\.directory\\.${table}\\.not_a_directory`,
					),
				},
				{
					name: `the ${table} table that is a symbolic link`,
					change: {
						alter: (directory: string) => {
							renameSync(
								tableDirectoryOf(directory, table),
								join(directory, "elsewhere"),
							);
							symlinkSync(
								join(directory, "elsewhere"),
								tableDirectoryOf(directory, table),
							);
						},
					},
					reason: new RegExp(
						`${table}: error\\.directory\\.${table}\\.symbolic_link`,
					),
				},
				{
					name: `a file in the ${table} table that is no record directory`,
					change: {
						alter: (directory: string) => {
							writeFileSync(
								join(tableDirectoryOf(directory, table), "note.txt"),
								"text",
							);
						},
					},
					reason: new RegExp(
						`${table}/note\\.txt: error\\.directory\\.${table}\\.unknown_name`,
					),
				},
				{
					name: `a record directory of the ${table} table that is a file`,
					change: {
						alter: (directory: string) => {
							writeFileSync(
								join(tableDirectoryOf(directory, table), `${table}_note`),
								"text",
							);
						},
					},
					reason: new RegExp(
						`${table}/${table}_note: error\\.directory\\.record\\.not_a_directory`,
					),
				},
			]),
			{
				name: "an execution table whose name is in another case",
				change: {
					alter: (directory: string) => {
						const table = tableDirectoryOf(directory, "execution");
						renameSync(table, `${table}.tmp`);
						renameSync(`${table}.tmp`, join(dirname(table), "Execution"));
					},
				},
				reason:
					/task\/task_\w+\/Execution: error\.directory\.record\.unknown_name/,
			},
			{
				name: "a file directory whose name is in another case",
				change: {
					alter: (directory: string) => {
						const path = fileDirectoryOf(directory);
						renameSync(path, `${path}.tmp`);
						renameSync(`${path}.tmp`, join(dirname(path), "FILE"));
					},
				},
				reason:
					/^task\/task_\w+\/execution\/execution_\w+\/FILE: error\.directory\.record\.unknown_name\ntask\/task_\w+\/execution\/execution_\w+\/evidence\/evidence_\w+\/record\.md: error\.evidence\.link\.missing_file/,
			},
			{
				name: "a named pipe under the file directory",
				change: {
					alter: (directory: string) => {
						execFileSync("mkfifo", [join(fileDirectoryOf(directory), "pipe")]);
					},
				},
				reason:
					/^task\/task_\w+\/execution\/execution_\w+\/file\/pipe: error\.directory\.file\.not_a_file\n$/,
			},
			{
				name: "a file of an ended execution whose name holds a line feed and that no evidence links",
				change: {
					alter: (directory: string) => {
						writeFileSync(join(fileDirectoryOf(directory), "a\nb.log"), "text");
					},
				},
				reason:
					/^task\/task_\w+\/execution\/execution_\w+\/file\/a\\u000ab\.log: error\.directory\.file\.unlinked\n$/,
			},
			{
				name: "a file directory that is a file",
				change: {
					alter: (directory: string) => {
						rmSync(fileDirectoryOf(directory), { recursive: true });
						writeFileSync(fileDirectoryOf(directory), "text");
					},
				},
				reason:
					/execution\/execution_\w+\/file: error\.directory\.file\.not_a_directory/,
			},
			{
				name: "a file directory in the record directory of an evidence",
				change: {
					alter: (directory: string) => {
						mkdirSync(
							join(directory, dirname(evidencePathOf(directory, 0)), "file"),
						);
					},
				},
				reason:
					/evidence\/evidence_\w+\/file: error\.directory\.record\.unknown_name/,
			},
			{
				name: "a runtime file in the record directory of an execution",
				change: {
					alter: (directory: string) => {
						writeFileSync(
							join(directory, completedExecutionPath, runtimeFile),
							'{"version": 1, "status": 3, "message": []}',
						);
					},
				},
				reason:
					/execution\/execution_\w+\/runtime\.json: error\.directory\.record\.unknown_name/,
			},
			{
				name: "a file of an ended execution that no evidence links",
				change: {
					alter: (directory: string) => {
						writeFileSync(
							join(fileDirectoryOf(directory), "build.log"),
							"text",
						);
					},
				},
				reason:
					/execution\/execution_\w+\/file\/build\.log: error\.directory\.file\.unlinked/,
			},
			{
				name: "a file of an ended execution whose name starts with a dot and that no evidence links",
				change: {
					alter: (directory: string) => {
						writeFileSync(join(fileDirectoryOf(directory), ".env"), "text");
					},
				},
				reason:
					/execution\/execution_\w+\/file\/\.env: error\.directory\.file\.unlinked/,
			},
			{
				name: "a file of an execution outside its file directory",
				change: {
					alter: (directory: string) => {
						applyChange(directory, running);
						writeFileSync(
							join(directory, completedExecutionPath, "build.log"),
							"x",
						);
					},
				},
				reason:
					/execution\/execution_\w+\/build\.log: error\.directory\.record\.unknown_name/,
			},
			{
				name: "a symbolic link under the file directory that no evidence links",
				change: {
					alter: (directory: string) => {
						symlinkSync("/etc/hosts", join(fileDirectoryOf(directory), "leak"));
					},
				},
				reason:
					/execution\/execution_\w+\/file\/leak: error\.directory\.file\.symbolic_link/,
			},
			{
				name: "an execution whose task id names another task than the directory that holds it",
				change: {
					alter: (directory: string) => {
						const id = idOf(pathOf(directory, "task"));
						applyChange(
							directory,
							editExecution(`task_id: ${id}`, `task_id: ${otherId(id)}`),
						);
					},
				},
				reason:
					/execution\/execution_\w+\/record\.md: error\.execution\.task_id\.directory_mismatch/,
			},
			{
				name: "an id that differs from the name of the record directory",
				change: {
					alter: (directory: string) => {
						renameSync(
							join(directory, completedExecutionPath),
							join(
								directory,
								"task",
								completedTaskId,
								"execution",
								otherId(completedExecutionId),
							),
						);
					},
				},
				reason:
					/execution\/execution_\w+\/record\.md: error\.execution\.id\.directory_name_mismatch/,
			},
			{
				name: "an end before the start",
				change: editExecution(
					"ended_at: 1765095240000",
					"ended_at: 1765000000000",
				),
				reason:
					/execution\/execution_\w+\/record\.md: error\.execution\.ended_at\.before_started_at/,
			},
			{
				name: "a missing error section",
				change: editExecution("## Error", ""),
				reason:
					/execution\/execution_\w+\/record\.md: error\.execution\.error\.missing_section/,
			},
			{
				name: "a record directory with no record file",
				change: {
					alter: (directory: string) => {
						mkdirSync(
							join(
								directory,
								"task",
								completedTaskId,
								"execution",
								otherId(completedExecutionId),
							),
						);
					},
				},
				reason:
					/execution\/execution_01M97XEYRDEXXFFW2QQCVZ46F0\/record\.md: error\.directory\.record\.missing/,
			},
			{
				name: "a record file that is a directory",
				change: {
					alter: (directory: string) => {
						mkdirSync(
							join(
								directory,
								"task",
								completedTaskId,
								"execution",
								otherId(completedExecutionId),
								recordFile,
							),
							{ recursive: true },
						);
					},
				},
				reason:
					/execution\/execution_01M97XEYRDEXXFFW2QQCVZ46F0\/record\.md: error\.directory\.record\.not_a_file/,
			},
		]);
	});

	test("edge case: refuses an evidence that does not belong to its execution", async () => {
		await refuseEach("completed", [
			{
				name: "an evidence id with no record",
				change: {
					alter: (directory: string) => {
						const id = idOf(pathOf(directory, "evidence"));
						applyChange(
							directory,
							editExecution(`  - ${id}\n`, `  - ${otherId(id)}\n`),
						);
					},
				},
				reason:
					/execution\/execution_\w+\/record\.md: error\.execution\.evidence\.missing_record/,
			},
			{
				name: "an evidence that the execution does not list",
				change: {
					alter: (directory: string) => {
						const id = idOf(evidencePathOf(directory, 2));
						applyChange(directory, editExecution(`  - ${id}\n`, ""));
					},
				},
				reason:
					/execution\/execution_\w+\/record\.md: error\.execution\.evidence\.unlisted/,
			},
			{
				name: "an evidence id that the execution lists twice",
				change: {
					alter: (directory: string) => {
						const id = idOf(pathOf(directory, "evidence"));
						applyChange(
							directory,
							editExecution(`  - ${id}\n`, `  - ${id}\n  - ${id}\n`),
						);
					},
				},
				reason:
					/execution\/execution_\w+\/record\.md: error\.execution\.evidence\.duplicated_id/,
			},
			{
				name: "an evidence whose execution id names another execution than the directory that holds it",
				change: {
					alter: (directory: string) => {
						const id = idOf(pathOf(directory, "execution"));
						rmSync(join(fileDirectoryOf(directory), "verification", "1.txt"));
						applyChange(directory, [
							editEvidence(0, {
								from: `link: ${fileLinkPrefix}verification/1.txt\n`,
								to: "",
							}),
							editEvidence(0, {
								from: `execution_id: ${id}`,
								to: `execution_id: ${otherId(id)}`,
							}),
						]);
					},
				},
				reason:
					/evidence\/evidence_\w+\/record\.md: error\.evidence\.execution_id\.directory_mismatch/,
			},
			{
				name: "an evidence in the directory of an execution with no record file",
				change: {
					alter: (directory: string) => {
						rmSync(join(directory, completedExecutionPath, recordFile));
					},
				},
				reason:
					/execution\/execution_\w+\/record\.md: error\.directory\.record\.missing/,
			},
			{
				name: "a verification of a command that the task does not hold",
				change: editEvidence(0, {
					from: "command: pnpm run check",
					to: "command: make",
				}),
				reason:
					/evidence\/evidence_\w+\/record\.md: error\.evidence\.verification\.unknown_command/,
			},
			{
				name: "two verifications of one command in one execution",
				change: {
					alter: (directory: string) => {
						const id = idOf(pathOf(directory, "evidence"));
						const copyId = otherId(idOf(evidencePathOf(directory, 2)));
						const source = dirname(pathOf(directory, "evidence"));
						const target = join(dirname(source), copyId);
						cpSync(join(directory, source), join(directory, target), {
							recursive: true,
						});
						edit({
							directory,
							path: `${target}/${recordFile}`,
							from: id,
							to: copyId,
						});
						applyChange(
							directory,
							editExecution("evidence:\n", `evidence:\n  - ${copyId}\n`),
						);
					},
				},
				reason:
					/evidence\/evidence_\w+\/record\.md: error\.evidence\.verification\.duplicated_command/,
			},
		]);
	});

	test("edge case: refuses an evidence whose link or content breaks the contract", async () => {
		const linkReason =
			/evidence\/evidence_\w+\/record\.md: error\.evidence\.link\.malformed_pattern/;
		const outsideReason =
			/evidence\/evidence_\w+\/record\.md: error\.evidence\.link\.outside_file_directory/;
		const symbolicLinkReason =
			/evidence\/evidence_\w+\/record\.md: error\.evidence\.link\.symbolic_link/;
		await refuseEach("completed", [
			{
				name: "no link and an empty content",
				change: editEvidence(2, { from: `link: ${outputLink}\n`, to: "" }),
				reason:
					/evidence\/evidence_\w+\/record\.md: error\.evidence\.content\.missing_without_link/,
			},
			{
				name: "a link to a file that does not exist",
				change: editEvidence(2, {
					from: outputLink,
					to: `${fileLinkPrefix}missing.jsonl`,
				}),
				reason:
					/evidence\/evidence_\w+\/record\.md: error\.evidence\.link\.missing_file/,
			},
			{
				name: "a link of a running execution that differs from the name of its file in the case of a letter",
				change: [
					running,
					editEvidence(2, {
						from: outputLink,
						to: `${fileLinkPrefix}OUTPUT.md`,
					}),
				],
				reason:
					/evidence\/evidence_\w+\/record\.md: error\.evidence\.link\.missing_file/,
			},
			{
				name: "a link of a running execution that differs from the name of its file in the Unicode form of a letter",
				change: [
					running,
					{
						alter: (directory: string) => {
							renameSync(
								outputFileOf(directory),
								join(fileDirectoryOf(directory), "caf\u00e9.jsonl"),
							);
						},
					},
					editEvidence(2, {
						from: outputLink,
						to: `${fileLinkPrefix}${encodeURIComponent("cafe\u0301.jsonl")}`,
					}),
				],
				reason:
					/evidence\/evidence_\w+\/record\.md: error\.evidence\.link\.missing_file/,
			},
			{
				name: "a link to a directory",
				change: {
					alter: (directory: string) => {
						mkdirSync(join(fileDirectoryOf(directory), "log"));
						applyChange(
							directory,
							editEvidence(2, {
								from: outputLink,
								to: `${fileLinkPrefix}log`,
							}),
						);
					},
				},
				reason:
					/evidence\/evidence_\w+\/record\.md: error\.evidence\.link\.missing_file/,
			},
			...[
				`${fileLinkPrefix}../../../task/secret`,
				`${fileLinkPrefix}door/../output.md`,
				`${fileLinkPrefix}%2e%2e/record.md`,
				`file:///execution/${completedExecutionId}/file/output.md`,
				`file:///${completedExecutionPath}/file`,
				`file:///${completedExecutionPath}/record.md`,
				`file:///${completedExecutionPath}/output.md`,
				`file:///task/${otherId(completedTaskId)}/execution/${completedExecutionId}/file/output.md`,
				`file:///file/${completedExecutionId}/output.md`,
				"file:///file/output.md",
				"file:///output.md",
				"file:///etc/hosts",
				`file:///evidence/${completedExecutionId}/file/output.md`,
			].map((link) => ({
				name: `the link ${link}`,
				change: editEvidence(2, { from: outputLink, to: link }),
				reason: outsideReason,
			})),
			...[
				"ftp://example.com/output.md",
				"javascript:alert(1)",
				"https:///user:secret@example.com/output.md",
				`${outputLink}/`,
				`${fileLinkPrefix}/output.md`,
				`${completedExecutionPath}/file/output.md`,
				`/${completedExecutionPath}/file/output.md`,
				`file://${completedExecutionPath}/file/output.md`,
				`file://localhost/${completedExecutionPath}/file/output.md`,
				`file:/${completedExecutionPath}/file/output.md`,
				`FILE:///${completedExecutionPath}/file/output.md`,
				`${fileLinkPrefix}%6Futput.md`,
				`${fileLinkPrefix}log%2Foutput.md`,
				`${fileLinkPrefix}output.md%00`,
				`${fileLinkPrefix}%ZZ.jsonl`,
				`'${fileLinkPrefix}a b.jsonl'`,
				`${outputLink}?x=1`,
				"s3://bucket",
				"s3://bucket/",
				"s3:///output.md",
				"S3://bucket/output.md",
				"r2://",
				"gs://bucket/output.md",
			].map((link) => ({
				name: `the link ${link}`,
				change: editEvidence(2, { from: outputLink, to: link }),
				reason: linkReason,
			})),
			...["s3", "r2"].map((scheme) => ({
				name: `a ${scheme} link with a key and a secret before the bucket`,
				change: editEvidence(2, {
					from: outputLink,
					to: `${scheme}://${["key", "secret"].join(":")}@bucket/output.md`,
				}),
				reason:
					/evidence\/evidence_\w+\/record\.md: error\.evidence\.link\.credential_in_url/,
			})),
			{
				name: "a link with a user name and a password",
				change: editEvidence(2, {
					from: outputLink,
					to: "https://user:secret@example.com/output.md",
				}),
				reason:
					/evidence\/evidence_\w+\/record\.md: error\.evidence\.link\.credential_in_url/,
			},
			{
				name: "a link of 5000 characters",
				change: editEvidence(2, {
					from: outputLink,
					to: `${fileLinkPrefix}${"a".repeat(5000)}`,
				}),
				reason:
					/evidence\/evidence_\w+\/record\.md: error\.evidence\.link\.missing_file/,
			},
			{
				name: "a link to a file of another execution",
				change: {
					alter: (directory: string) => {
						const other = join(
							directory,
							"task",
							completedTaskId,
							"execution",
							executionId,
							"file",
						);
						mkdirSync(other, { recursive: true });
						writeFileSync(join(other, "output.md"), "x");
						applyChange(
							directory,
							editEvidence(2, {
								from: outputLink,
								to: `file:///task/${completedTaskId}/execution/${executionId}/file/output.md`,
							}),
						);
					},
				},
				reason:
					/evidence\/evidence_\w+\/record\.md: error\.evidence\.link\.outside_execution_directory/,
			},
			{
				name: "a link to a symbolic link",
				change: {
					alter: (directory: string) => {
						const file = outputFileOf(directory);
						rmSync(file);
						symlinkSync("/etc/hosts", file);
					},
				},
				reason: symbolicLinkReason,
			},
			...[
				{
					partList: [completedExecutionPath, "file"],
					reason: symbolicLinkReason,
				},
				{
					partList: [completedExecutionPath],
					reason:
						/task\/task_\w+\/execution\/execution_\w+: error\.directory\.record\.symbolic_link/,
				},
				{
					partList: ["task", completedTaskId, "execution"],
					reason:
						/task\/task_\w+\/execution: error\.directory\.execution\.symbolic_link/,
				},
			].map((linked) => ({
				name: `a link through ${linked.partList.join("/")} that is a symbolic link`,
				change: {
					alter: (directory: string) => {
						const path = join(directory, ...linked.partList);
						renameSync(path, join(directory, "elsewhere"));
						symlinkSync(join(directory, "elsewhere"), path);
					},
				},
				reason: linked.reason,
			})),
		]);
	});
});
