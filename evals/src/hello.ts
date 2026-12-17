import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";

interface Ran {
	status: number;
	stdout: string;
}

interface CommandParams {
	file: string;
	argumentList: string[];
}

interface TaskParams {
	record: string;
	binding: string;
}

interface TaskTextParams {
	id: string;
	binding: string;
}

const repository = resolve(import.meta.dirname, "..", "..");
const clientCommand = join(repository, "client", "src", "command.ts");
const contractCommand = join(repository, "contracts", "src", "command.ts");
const credentialTarget = "/credential";
const tokenVariable = "E2E_GH_TOKEN";
const helloCommand = "test -f hello.txt";
const gitIdentity = {
	name: "KanthorD",
	email: "kanthord@users.noreply.github.com",
};

const Option = z.object({
	model: z.string().default("anthropic/claude-sonnet-5-5:high"),
	credential: z
		.string()
		.default(join(homedir(), ".config", "kanthord", "auth.json")),
	repository: z
		.string()
		.default(process.env.E2E_GH_REPO ?? "kanthorlabs/kanthord-verify"),
	base: z.string().default(process.env.E2E_GH_BASE_BRANCH ?? "main"),
	variable: z
		.string()
		.optional()
		.transform((value) =>
			value === undefined && process.env[tokenVariable] !== undefined
				? tokenVariable
				: value,
		),
	"base-url": z.string().optional(),
	network: z.string().optional(),
	directory: z.string().default(join(repository, ".dev", "evals")),
});

const OutcomeLine = z.looseObject({
	task_id: z.string(),
	outcome: z.string(),
	pr: z.string().optional(),
});

const optionOf = () =>
	Option.parse(
		parseArgs({
			options: {
				model: { type: "string" },
				credential: { type: "string" },
				repository: { type: "string" },
				base: { type: "string" },
				variable: { type: "string" },
				"base-url": { type: "string" },
				network: { type: "string" },
				directory: { type: "string" },
			},
			strict: true,
		}).values,
	);

const run = (params: CommandParams): Promise<Ran> =>
	new Promise((settle) => {
		const child = spawn(
			process.execPath,
			[params.file, ...params.argumentList],
			{
				stdio: ["ignore", "pipe", "inherit"],
			},
		);
		let stdout = "";
		child.stdout.setEncoding("utf8");
		child.stdout.on("data", (chunk: string) => {
			stdout += chunk;
		});
		child.on("close", (status) => settle({ status: status ?? 1, stdout }));
	});

const splitModel = (text: string) => {
	const position = text.lastIndexOf(":");
	return { model: text.slice(0, position), thinking: text.slice(position + 1) };
};

const taskTextOf = (params: TaskTextParams): string =>
	[
		"---",
		"version: 1",
		`id: ${params.id}`,
		"name: Write hello.txt",
		"label:",
		"  worker: coder",
		"bindings:",
		`  repository: '${params.binding}'`,
		"verification:",
		`  - '${helloCommand}'`,
		"---",
		"",
		"## Requirement",
		"",
		"Write the file hello.txt at the top of the repository, with one line of text.",
		"",
		"## Criterion",
		"",
		"The file hello.txt exists at the top of the repository, and nothing else changes.",
		"",
	].join("\n");

const writeAvailableTask = async (params: TaskParams): Promise<string> => {
	const id = basename(dirname(params.record));
	await writeFile(params.record, taskTextOf({ id, binding: params.binding }));
	await writeFile(
		join(dirname(params.record), "runtime.json"),
		`${JSON.stringify({ version: 1, status: 1, message: [] })}\n`,
	);
	return id;
};

const configOf = (option: z.infer<typeof Option>): string => {
	const credential = resolve(option.credential);
	return JSON.stringify(
		{
			version: 1,
			directory: "client",
			mission: { kind: "file", root: "root" },
			llm: {
				...splitModel(option.model),
				variables: [],
				credential: {
					kind: "file",
					path: `${credentialTarget}/${basename(credential)}`,
				},
				...(option["base-url"] === undefined
					? {}
					: { base_url: option["base-url"] }),
			},
			platform: {
				container: {
					credential: dirname(credential),
					...(option.network === undefined ? {} : { network: option.network }),
				},
			},
			git: {
				...gitIdentity,
				host: {
					github: {
						kind: "gh",
						...(option.variable === undefined
							? {}
							: { variable: option.variable }),
					},
				},
			},
			worker: [{ kind: "coder", selector: { worker: "coder" } }],
		},
		null,
		"\t",
	);
};

const columnOf = (record: string, column: string): string =>
	record
		.split("\n")
		.find((line) => line.startsWith(`${column}: `))
		?.slice(column.length + 2) ?? "";

const executionRecordOf = async (
	root: string,
	line: string,
): Promise<string> => {
	const outcome = OutcomeLine.parse(JSON.parse(line));
	const executionId = z.string().parse(outcome.execution_id);
	return readFile(
		join(root, "task", outcome.task_id, "execution", executionId, "record.md"),
		"utf8",
	);
};

const main = async (): Promise<number> => {
	const option = optionOf();
	const directory = join(
		resolve(option.directory),
		new Date().toISOString().replaceAll(":", "-"),
	);
	const root = join(directory, "root");
	const config = join(directory, "client.json");
	await mkdir(root, { recursive: true });
	const created = await run({
		file: contractCommand,
		argumentList: ["new", "task", root],
	});
	const taskId = await writeAvailableTask({
		record: created.stdout.trim(),
		binding: `git@github.com:${option.repository}.git#${option.base}`,
	});
	await writeFile(config, configOf(option));
	const client = await run({
		file: clientCommand,
		argumentList: ["run", "--config", config],
	});
	const validated = await run({
		file: contractCommand,
		argumentList: ["validate", root],
	});
	const [line = "{}"] = client.stdout.split("\n").filter((item) => item !== "");
	const outcome = OutcomeLine.safeParse(JSON.parse(line));
	const record = outcome.success ? await executionRecordOf(root, line) : "";
	const summary = {
		directory,
		task_id: taskId,
		outcome: outcome.success ? outcome.data.outcome : "none",
		pr: outcome.success ? (outcome.data.pr ?? null) : null,
		model: columnOf(record, "model"),
		revision: columnOf(record, "revision"),
		valid: validated.status === 0,
	};
	console.log(JSON.stringify(summary));
	return summary.outcome === "completed" && summary.valid ? 0 : 1;
};

process.exitCode = await main();
