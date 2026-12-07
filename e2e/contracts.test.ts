import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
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

type Change = (directory: string) => void;

const repository = resolve(import.meta.dirname, "..");
const command = join(repository, "contracts", "src", "command.ts");
const exampleDirectory = join(repository, "contracts", "example");
const executionId = "execution_01M97XEYRE88BQE94WCW644Y64";

const contract = (argumentList: string[]): Run => {
	const result = spawnSync("node", [command, ...argumentList], {
		encoding: "utf8",
	});
	return { status: result.status, output: `${result.stdout}${result.stderr}` };
};

const withDirectory = (use: Change): void => {
	const directory = mkdtempSync(join(tmpdir(), "kanthord-contract-"));
	try {
		use(directory);
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
};

const validateAfter = (example: string, change: Change): Run => {
	let result: Run = { status: null, output: "" };
	withDirectory((directory) => {
		cpSync(join(exampleDirectory, example), directory, { recursive: true });
		change(directory);
		result = contract(["validate", directory]);
	});
	return result;
};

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

const editTask = (from: string, to: string): Change => {
	return (directory) =>
		edit({ directory, path: pathOf(directory, "input/task_"), from, to });
};

const editExecution = (from: string, to: string): Change => {
	return (directory) =>
		edit({ directory, path: pathOf(directory, "output/execution_"), from, to });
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
	assert.match(result.output, /The task directory follows the contract/);
};

const keep: Change = () => {};

describe("validate a task", { concurrency: true }, () => {
	test("accepts each example", () => {
		for (const example of readdirSync(exampleDirectory)) {
			accept(validateAfter(example, keep));
		}
	});

	test("accepts a new task after its sections are filled", () => {
		withDirectory((directory) => {
			const created = contract(["new", "task", directory]);
			assert.equal(created.status, 0, created.output);
			refuse(
				contract(["validate", directory]),
				/input\/task_.*: error\.task\.requirement\.empty/,
			);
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
			accept(contract(["validate", directory]));
			refuse(
				contract(["new", "task", directory]),
				/input: error\.directory\.task\.already_exists/,
			);
		});
	});

	test("refuses an id of the wrong form", () => {
		refuse(
			validateAfter("available", editTask("id: task_", "id: job_")),
			/input\/task_.*: error\.task\.id\.malformed_pattern/,
		);
	});

	test("refuses an id that differs from the name of the file", () => {
		refuse(
			validateAfter("available", (directory) => {
				const path = pathOf(directory, "input/task_");
				renameSync(
					join(directory, path),
					join(directory, "input", `${otherId(idOf(path))}.md`),
				);
			}),
			/input\/task_.*: error\.task\.id\.file_name_mismatch/,
		);
	});

	test("refuses a file with CRLF line endings", () => {
		refuse(
			validateAfter("available", (directory) => {
				const file = join(directory, pathOf(directory, "input/task_"));
				writeFileSync(
					file,
					readFileSync(file, "utf8").replaceAll("\n", "\r\n"),
				);
			}),
			/input\/task_.*: error\.task\.file\.carriage_return/,
		);
	});

	test("names a key that appears twice", () => {
		refuse(
			validateAfter("available", editTask("status: 1", "status: 1\nstatus: 1")),
			/input\/task_.*: error\.task\.frontmatter\.malformed \{"reason":"Map keys must be unique/,
		);
	});

	test("refuses a record path that is a directory", () => {
		refuse(
			validateAfter("completed", (directory) => {
				mkdirSync(
					join(directory, "output", "execution_01M97XEYRDEXXFFW2QQCVZ46F9.md"),
				);
			}),
			/output\/execution_01M97XEYRDEXXFFW2QQCVZ46F9.md: error\.directory\.record\.not_a_file/,
		);
	});

	test("refuses an unknown column", () => {
		refuse(
			validateAfter(
				"available",
				editTask("status: 1", "status: 1\npriority: 1"),
			),
			/input\/task_.*: error\.task\.column\.unknown \{"column":"priority"\}/,
		);
	});

	test("refuses a missing column", () => {
		refuse(
			validateAfter("available", editTask("name: Add a health endpoint\n", "")),
			/input\/task_.*: error\.task\.name\.missing/,
		);
	});

	test("refuses a column of the wrong type", () => {
		refuse(
			validateAfter("available", editTask("status: 1", "status: available")),
			/input\/task_.*: error\.task\.status\.unknown_value/,
		);
	});

	test("refuses a status outside the enum", () => {
		refuse(
			validateAfter("available", editTask("status: 1", "status: 4")),
			/input\/task_.*: error\.task\.status\.unknown_value/,
		);
	});

	test("refuses another version", () => {
		refuse(
			validateAfter("available", editTask("version: 1", "version: 2")),
			/input\/task_.*: error\.task\.version\.unsupported/,
		);
	});

	test("refuses a missing section", () => {
		refuse(
			validateAfter("available", editTask("## Criterion", "Criterion")),
			/input\/task_.*: error\.task\.criterion\.missing_section/,
		);
	});

	test("refuses an unknown section", () => {
		refuse(
			validateAfter(
				"available",
				editTask("## Criterion", "## Note\n\nText.\n\n## Criterion"),
			),
			/input\/task_.*: error\.task\.section\.unknown \{"heading":"Note"\}/,
		);
	});

	test("refuses a section out of order", () => {
		refuse(
			validateAfter("available", (directory) => {
				editTask("## Requirement", "## Swap")(directory);
				editTask("## Criterion", "## Requirement")(directory);
				editTask("## Swap", "## Criterion")(directory);
			}),
			/input\/task_.*: error\.task\.section\.out_of_order/,
		);
	});

	test("accepts a level 2 heading inside a fenced code block", () => {
		accept(
			validateAfter(
				"available",
				editTask("## Criterion", "```\n## Not a section\n```\n\n## Criterion"),
			),
		);
	});

	test("accepts a level 2 heading inside a fence of another character", () => {
		accept(
			validateAfter(
				"available",
				editTask(
					"## Criterion",
					"~~~\n```\n## Not a section\n~~~\n\n## Criterion",
				),
			),
		);
	});

	test("refuses a label outside the syntax", () => {
		refuse(
			validateAfter("available", editTask("worker: coder", "worker: co der")),
			/input\/task_.*: error\.task\.label\.malformed_value \{"path":"label.worker"\}/,
		);
	});

	test("refuses an unknown binding kind", () => {
		refuse(
			validateAfter("available", editTask("  repository: ", "  storage: ")),
			/input\/task_.*: error\.task\.bindings\.unknown_key \{"path":"bindings","key":"storage"\}/,
		);
	});

	test("refuses a repository binding without a position", () => {
		refuse(
			validateAfter("available", editTask("example.git#main", "example.git")),
			/input\/task_.*: error\.task\.bindings\.missing_position \{"path":"bindings.repository"\}/,
		);
	});

	for (const address of [
		"https://github.com/kanthorlabs/example.git#v1.0.0",
		"ssh://git@github.com/kanthorlabs/example.git#3f2a9c1",
		"file:///srv/git/example.git#main",
	]) {
		test(`accepts the repository binding ${address}`, () => {
			accept(
				validateAfter(
					"available",
					editTask("git@github.com:kanthorlabs/example.git#main", address),
				),
			);
		});
	}

	for (const [address, reason] of [
		["http://github.com/kanthorlabs/example.git#main", "unsupported_protocol"],
		[
			"https://token@github.com/kanthorlabs/example.git#main",
			"credential_in_address",
		],
		["git@github.com:kanthorlabs/example.git#-main", "malformed_position"],
	]) {
		test(`refuses the repository binding ${address}`, () => {
			const result = validateAfter(
				"available",
				editTask("git@github.com:kanthorlabs/example.git#main", address ?? ""),
			);
			assert.equal(result.status, 1, result.output);
			assert.ok(
				result.output.includes(`error.task.bindings.${reason}`),
				result.output,
			);
		});
	}

	test("accepts a status of the error side", () => {
		accept(validateAfter("available", editTask("status: 1", "status: -3")));
	});

	test("refuses text before the first section", () => {
		refuse(
			validateAfter(
				"available",
				editTask("## Requirement", "Some text.\n\n## Requirement"),
			),
			/input\/task_.*: error\.task\.body\.text_before_section/,
		);
	});

	test("accepts a level 2 heading inside a block quote", () => {
		accept(
			validateAfter(
				"available",
				editTask("## Criterion", "> ## Quoted\n\n## Criterion"),
			),
		);
	});

	test("accepts an empty verification list", () => {
		accept(
			validateAfter(
				"available",
				editTask(
					"verification:\n  - pnpm run check\n  - pnpm run test:health",
					"verification: []",
				),
			),
		);
	});

	test("refuses the same command twice", () => {
		refuse(
			validateAfter(
				"available",
				editTask("  - pnpm run test:health", "  - pnpm run check"),
			),
			/input\/task_.*: error\.task\.verification\.duplicated_command/,
		);
	});

	test("refuses an external that is not an http or https URL", () => {
		refuse(
			validateAfter(
				"available",
				editTask(
					"https://github.com/kanthorlabs/example/issues/12",
					"javascript:alert(1)",
				),
			),
			/input\/task_.*: error\.task\.externals\.not_web_url \{"path":"externals.github.issue"\}/,
		);
	});

	test("refuses a label prefix longer than 253 characters", () => {
		refuse(
			validateAfter(
				"available",
				editTask("  worker: coder", `  ${"a".repeat(254)}/worker: coder`),
			),
			/input\/task_.*: error\.task\.label\.malformed_key/,
		);
	});

	test("accepts a label prefix of 253 characters", () => {
		accept(
			validateAfter(
				"available",
				editTask("  worker: coder", `  ${"a".repeat(253)}/worker: coder`),
			),
		);
	});

	test("refuses two task records", () => {
		refuse(
			validateAfter("available", (directory) => {
				const path = pathOf(directory, "input/task_");
				const id = idOf(path);
				const copy = `input/${otherId(id)}.md`;
				cpSync(join(directory, path), join(directory, copy));
				edit({ directory, path: copy, from: id, to: otherId(id) });
			}),
			/input: error\.directory\.task\.not_single \{"count":2\}/,
		);
	});
});

describe("validate an execution", { concurrency: true }, () => {
	test("refuses an execution of another task", () => {
		refuse(
			validateAfter("completed", (directory) => {
				const id = idOf(pathOf(directory, "input/task_"));
				editExecution(`task_id: ${id}`, `task_id: ${otherId(id)}`)(directory);
			}),
			/output\/execution_.*: error\.execution\.task_id\.mismatch/,
		);
	});

	test("refuses an end before the start", () => {
		refuse(
			validateAfter(
				"completed",
				editExecution("ended_at: 1765095240000", "ended_at: 1765000000000"),
			),
			/output\/execution_.*: error\.execution\.ended_at\.before_started_at/,
		);
	});

	test("refuses a missing error section", () => {
		refuse(
			validateAfter("completed", editExecution("## Error", "")),
			/output\/execution_.*: error\.execution\.error\.missing_section/,
		);
	});

	test("refuses an evidence id with no record", () => {
		refuse(
			validateAfter("completed", (directory) => {
				const id = idOf(pathOf(directory, "output/evidence_"));
				editExecution(`  - ${id}\n`, `  - ${otherId(id)}\n`)(directory);
			}),
			/output\/execution_.*: error\.execution\.evidence\.missing_record/,
		);
	});

	test("refuses an evidence that the execution does not list", () => {
		refuse(
			validateAfter("completed", (directory) => {
				const id = idOf(evidencePathOf(directory, 2));
				editExecution(`  - ${id}\n`, "")(directory);
			}),
			/output\/execution_.*: error\.execution\.evidence\.unlisted/,
		);
	});

	test("refuses an evidence of another execution", () => {
		refuse(
			validateAfter("completed", (directory) => {
				const id = idOf(pathOf(directory, "output/execution_"));
				edit({
					directory,
					path: pathOf(directory, "output/evidence_"),
					from: `execution_id: ${id}`,
					to: `execution_id: ${otherId(id)}`,
				});
			}),
			/output\/evidence_.*: error\.evidence\.execution_id\.unknown/,
		);
	});

	test("refuses a verification of a command that the task does not hold", () => {
		refuse(
			validateAfter("completed", (directory) => {
				edit({
					directory,
					path: pathOf(directory, "output/evidence_"),
					from: "command: pnpm run check",
					to: "command: make",
				});
			}),
			/output\/evidence_.*: error\.evidence\.verification\.unknown_command/,
		);
	});

	test("refuses an evidence with no link and an empty content", () => {
		refuse(
			validateAfter("completed", (directory) => {
				edit({
					directory,
					path: evidencePathOf(directory, 2),
					from: "link: file/session.jsonl\n",
					to: "",
				});
			}),
			/output\/evidence_.*: error\.evidence\.content\.missing_without_link/,
		);
	});

	test("refuses a link to a file that does not exist", () => {
		refuse(
			validateAfter("completed", (directory) => {
				edit({
					directory,
					path: evidencePathOf(directory, 2),
					from: "file/session.jsonl",
					to: "file/missing.jsonl",
				});
			}),
			/output\/evidence_.*: error\.evidence\.link\.missing_file/,
		);
	});

	test("refuses a link to a path outside the file directory", () => {
		refuse(
			validateAfter("completed", (directory) => {
				edit({
					directory,
					path: evidencePathOf(directory, 2),
					from: "file/session.jsonl",
					to: "file/../../input/secret",
				});
			}),
			/output\/evidence_.*: error\.evidence\.link\.outside_file_directory/,
		);
	});

	for (const link of [
		"ftp://example.com/session.jsonl",
		"javascript:alert(1)",
	]) {
		test(`refuses the link ${link}`, () => {
			refuse(
				validateAfter("completed", (directory) => {
					edit({
						directory,
						path: evidencePathOf(directory, 2),
						from: "file/session.jsonl",
						to: link,
					});
				}),
				/output\/evidence_.*: error\.evidence\.link\.malformed_pattern/,
			);
		});
	}

	test("refuses an evidence id that the execution lists twice", () => {
		refuse(
			validateAfter("completed", (directory) => {
				const id = idOf(pathOf(directory, "output/evidence_"));
				editExecution(`  - ${id}\n`, `  - ${id}\n  - ${id}\n`)(directory);
			}),
			/output\/execution_.*: error\.execution\.evidence\.duplicated_id/,
		);
	});

	test("refuses two verifications of one command in one execution", () => {
		refuse(
			validateAfter("completed", (directory) => {
				const path = pathOf(directory, "output/evidence_");
				const id = idOf(path);
				const copyId = otherId(evidencePathOf(directory, 2).slice(7, -3));
				const copy = `output/${copyId}.md`;
				cpSync(join(directory, path), join(directory, copy));
				edit({ directory, path: copy, from: id, to: copyId });
				editExecution("evidence:\n", `evidence:\n  - ${copyId}\n`)(directory);
			}),
			/output\/evidence_.*: error\.evidence\.verification\.duplicated_command/,
		);
	});

	test("refuses a link to a symbolic link", () => {
		refuse(
			validateAfter("completed", (directory) => {
				const file = join(directory, "output", "file", "session.jsonl");
				rmSync(file);
				symlinkSync("/etc/hosts", file);
			}),
			/output\/evidence_.*: error\.evidence\.link\.symbolic_link/,
		);
	});

	test("refuses a link through a directory that is a symbolic link", () => {
		refuse(
			validateAfter("completed", (directory) => {
				const file = join(directory, "output", "file");
				cpSync(file, join(directory, "elsewhere"), { recursive: true });
				rmSync(file, { recursive: true });
				symlinkSync(join(directory, "elsewhere"), file);
			}),
			/output\/evidence_.*: error\.evidence\.link\.symbolic_link/,
		);
	});

	test("accepts a link to a file whose name starts with two dots", () => {
		accept(
			validateAfter("completed", (directory) => {
				renameSync(
					join(directory, "output", "file", "session.jsonl"),
					join(directory, "output", "file", "..session.jsonl"),
				);
				edit({
					directory,
					path: evidencePathOf(directory, 2),
					from: "file/session.jsonl",
					to: "file/..session.jsonl",
				});
			}),
		);
	});

	test("accepts a link that is a URL", () => {
		accept(
			validateAfter("completed", (directory) => {
				edit({
					directory,
					path: evidencePathOf(directory, 2),
					from: "file/session.jsonl",
					to: "https://example.com/session.jsonl",
				});
			}),
		);
	});

	test("refuses an evidence without an execution", () => {
		refuse(
			validateAfter("completed", (directory) => {
				rmSync(join(directory, pathOf(directory, "output/execution_")));
			}),
			/output\/evidence_.*: error\.evidence\.execution_id\.unknown/,
		);
	});

	test("refuses a file that is no record", () => {
		refuse(
			validateAfter("completed", (directory) => {
				writeFileSync(join(directory, "output", "note.txt"), "text");
			}),
			/output\/note.txt: error\.directory\.output\.unknown_file/,
		);
	});
});

describe("validate several executions", { concurrency: true }, () => {
	test("accepts two executions and takes the outcome of the last one", () => {
		const result = validateAfter("retried", keep);
		accept(result);
		assert.match(
			result.output,
			/execution_\w+: blocked\nexecution_\w+: completed\nOutcome: completed/,
		);
	});

	test("refuses two executions that run", () => {
		refuse(
			validateAfter("retried", (directory) => {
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
			}),
			/output: error\.directory\.execution\.multiple_running \{"count":2\}/,
		);
	});

	test("has no outcome while the last execution runs", () => {
		const result = validateAfter("retried", (directory) => {
			const path = pathListOf(directory, "output/execution_")[1] ?? "";
			edit({ directory, path, from: "ended_at: 1765098600000\n", to: "" });
		});
		accept(result);
		assert.match(
			result.output,
			/execution_\w+: blocked\nexecution_\w+: running/,
		);
		assert.doesNotMatch(result.output, /Outcome/);
	});

	test("refuses an evidence that two executions list", () => {
		refuse(
			validateAfter("retried", (directory) => {
				const pathList = pathListOf(directory, "output/execution_");
				const id = idOf(pathOf(directory, "output/evidence_"));
				edit({
					directory,
					path: pathList[1] ?? "",
					from: "evidence:\n",
					to: `evidence:\n  - ${id}\n`,
				});
			}),
			/output\/execution_.*: error\.execution\.evidence\.belongs_to_other/,
		);
	});
});

describe("outcome", { concurrency: true }, () => {
	test("is completed when each command has a verification with exit code 0", () => {
		assert.match(validateAfter("completed", keep).output, /Outcome: completed/);
	});

	test("is blocked when one command exited with another code", () => {
		assert.match(validateAfter("blocked", keep).output, /Outcome: blocked/);
	});

	test("is blocked when one command has no evidence", () => {
		const result = validateAfter("completed", (directory) => {
			const path = evidencePathOf(directory, 1);
			editExecution(`  - ${idOf(path)}\n`, "")(directory);
			rmSync(join(directory, path));
		});
		accept(result);
		assert.match(result.output, /Outcome: blocked/);
	});

	test("is blocked when the error section is not empty", () => {
		const result = validateAfter(
			"completed",
			editExecution("## Error", "## Error\n\nError: the model request failed"),
		);
		accept(result);
		assert.match(result.output, /Outcome: blocked/);
	});

	test("is absent while the execution runs", () => {
		const result = validateAfter(
			"completed",
			editExecution("ended_at: 1765095240000\n", ""),
		);
		accept(result);
		assert.doesNotMatch(result.output, /Outcome/);
	});

	test("is completed with an empty verification list and an empty error", () => {
		const result = validateAfter("available", (directory) => {
			const id = idOf(pathOf(directory, "input/task_"));
			editTask(
				"verification:\n  - pnpm run check\n  - pnpm run test:health",
				"verification: []",
			)(directory);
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
		});
		accept(result);
		assert.match(result.output, /Outcome: completed/);
	});
});
