import assert from "node:assert/strict";
import { mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { before, describe, test } from "node:test";
import { z } from "zod";
import {
	agent,
	buildImage,
	type ContentBlock,
	eventListOf,
	type Run,
	requestListOf,
	runArgumentList,
	type Sandbox,
	type Step,
	sessionFileListOf,
	toolResultOf,
	withSandbox,
} from "./support/agent.ts";
import {
	amazonKey,
	amazonLine,
	fixtureValueCaseList,
	fixtureVariableCaseList,
	kindCaseList,
	noSecretTextList,
	password,
	privateKeyHead,
	privateKeyTail,
	type SecretCase,
	s3cret,
	stripeValue,
	valueList,
} from "./support/secret-case.ts";

interface WorkFile {
	path: string;
	text: string;
}

interface RedactCase {
	text: string;
	redacted: string;
}

interface EditCase {
	path: string;
	text: string;
	isRefused: boolean;
}

const EditDetail = z.object({ diff: z.string(), patch: z.string() });

const SessionResult = z.object({
	toolCallId: z.string(),
	content: z.array(z.object({ type: z.string(), text: z.string().optional() })),
	isError: z.boolean(),
});

type SessionResult = z.infer<typeof SessionResult>;

const detailKey = "details";

const agentRunLimit = 4;
const amazonMark = "redacted.secret.aws_access_key_id";
const keyMark = "redacted.secret.private_key";
const envMark = "redacted.secret.env_file_secret";
const literalMark = "redacted.secret.password_literal";
const markPrefix = "redacted.secret.";
const readRefused = "error.secret.read.refused";
const streamEvent = "tool_execution_update";
const amazonText = `first\n${amazonLine}\nlast\n`;
const amazonRedacted = `first\naws_key=${amazonMark}\nlast\n`;
const lineCount = 5000;
const megabyte = 1024 * 1024;
const editOld = "x = 1";
const editNew = "x = 2";

const keyBodyList = Array.from({ length: 5 }, (_, position) =>
	Buffer.from(`body line ${position} `.repeat(6))
		.toString("base64")
		.slice(0, 64),
);

const keyText = [privateKeyHead, ...keyBodyList, privateKeyTail].join("\n");

const valueRedactCaseList: RedactCase[] = [
	{
		text: `STRIPE_SECRET=${stripeValue} next`,
		redacted: `STRIPE_SECRET=${envMark} next`,
	},
	{
		text: `postgres://app:${s3cret}@db.internal:5432/app`,
		redacted:
			"postgres://app:redacted.secret.url_password@db.internal:5432/app",
	},
	{
		text: `dsn := "app:${s3cret}@tcp(db.internal:3306)/app"`,
		redacted:
			'dsn := "app:redacted.secret.go_mysql_dsn_password@tcp(db.internal:3306)/app"',
	},
	{
		text: `password = "${password}";`,
		redacted: `password = "${literalMark}";`,
	},
	{
		text: `NPM_TOKEN: "${stripeValue}"`,
		redacted: `NPM_TOKEN: "${envMark}"`,
	},
	{
		text: `  STRIPE_SECRET: "${stripeValue}"`,
		redacted: `  STRIPE_SECRET: "${literalMark}"`,
	},
	{
		text: `key=${amazonKey},next;`,
		redacted: `key=${amazonMark},next;`,
	},
	{
		text: `a=${amazonKey} b="${amazonKey}"`,
		redacted: `a=${amazonMark} b="${amazonMark}"`,
	},
	{
		text: `export STRIPE_SECRET=${stripeValue}; echo ok`,
		redacted: `export STRIPE_SECRET=${envMark} echo ok`,
	},
	{
		text: `12:STRIPE_SECRET = ${stripeValue} # live`,
		redacted: `12:STRIPE_SECRET = ${envMark} # live`,
	},
	{
		text: `a=postgres://app:${s3cret}@localhost/app b=postgres://app:${s3cret}@db/app`,
		redacted: `a=postgres://app:${s3cret}@localhost/app b=postgres://app:redacted.secret.url_password@db/app`,
	},
	{
		text: `STRIPE_SECRET=${envMark}`,
		redacted: `STRIPE_SECRET=${envMark}`,
	},
	{
		text: 'secret = "test_fixture-value";',
		redacted: 'secret = "test_fixture-value";',
	},
];

const keyRedactCaseList: RedactCase[] = [
	{
		text: `before\n${keyText}\nafter`,
		redacted: `before\n${keyMark}\nafter`,
	},
	{
		text: [...keyBodyList.slice(2), privateKeyTail, "after"].join("\n"),
		redacted: `${keyMark}\nafter`,
	},
	{
		text: ["before", privateKeyHead, ...keyBodyList.slice(0, 2)].join("\n"),
		redacted: `before\n${keyMark}`,
	},
	{
		text: [
			`12:${privateKeyHead}`,
			`13-${keyBodyList[0]}`,
			`14-${keyBodyList[1]}`,
			"15-the end.",
		].join("\n"),
		redacted: `12:${keyMark}\n15-the end.`,
	},
	{
		text: [
			privateKeyHead,
			"Proc-Type: 4,ENCRYPTED",
			"DEK-Info: AES-128-CBC,0123456789ABCDEF",
			"",
			...keyBodyList.slice(0, 2),
			"after the key.",
		].join("\n"),
		redacted: `${keyMark}\nafter the key.`,
	},
	{
		text: [
			privateKeyHead,
			keyBodyList[0],
			"# a note",
			keyBodyList[1],
			"after the key.",
		].join("\n"),
		redacted: `${keyMark}\nafter the key.`,
	},
];

const jsonRedactCaseList: RedactCase[] = [
	{
		text: `{"body":"{\\"password\\":\\"${password}\\"}"}`,
		redacted: `{"body":"{\\"password\\":\\"${literalMark}\\"}"}`,
	},
	{
		text: `{"level":"info","msg":"connect with password=\\"${password}\\""}`,
		redacted: `{"level":"info","msg":"connect with password=\\"${literalMark}\\""}`,
	},
	{
		text: `{"text":"line one\\nSTRIPE_SECRET=${stripeValue}"}`,
		redacted: `{"text":"line one\\nSTRIPE_SECRET=${envMark}"}`,
	},
];

const bashStepOf = (command: string): Step => ({
	tool: "bash",
	input: { command },
});

const writeWorkFile = (sandbox: Sandbox, file: WorkFile): void => {
	const path = join(sandbox.work, file.path);
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, file.text);
};

const textOfBlock = (block: ContentBlock | undefined): string => {
	const content = block?.content;
	if (typeof content === "string") {
		return content;
	}
	return Array.isArray(content)
		? content.map((part: ContentBlock) => part.text ?? "").join("")
		: "";
};

const blockListOf = (sandbox: Sandbox, idList: string[]): ContentBlock[] => {
	const last = requestListOf(sandbox).at(-1);
	return idList.map((id) => {
		const block = toolResultOf(last, id);
		assert.ok(block, `the fake received the result of ${id}`);
		return block;
	});
};

const idListOf = (count: number): string[] =>
	Array.from({ length: count }, (_, position) => `toolu_${position + 1}`);

const sessionTextOf = (sandbox: Sandbox): string => {
	const [file] = sessionFileListOf(sandbox);
	assert.ok(file, "the agent run wrote a session file");
	return readFileSync(join(sandbox.session, file), "utf8");
};

const messageOf = (sandbox: Sandbox, id: string): Record<string, unknown> => {
	const result = sessionTextOf(sandbox)
		.split("\n")
		.filter((line) => line !== "")
		.map((line) => JSON.parse(line).message)
		.find((message) => message?.toolCallId === id);
	assert.ok(result, `the session file holds the result of ${id}`);
	return result;
};

const sessionResultOf = (sandbox: Sandbox, id: string): SessionResult =>
	SessionResult.parse(messageOf(sandbox, id));

const detailOf = (sandbox: Sandbox, id: string): unknown =>
	messageOf(sandbox, id)[detailKey];

const stringListOf = (value: unknown): string[] => {
	if (typeof value === "string") {
		return [value];
	}
	if (Array.isArray(value)) {
		return value.flatMap(stringListOf);
	}
	return typeof value === "object" && value !== null
		? Object.values(value).flatMap(stringListOf)
		: [];
};

const countOf = (text: string, value: string): number =>
	text.split(value).length - 1;

const runAgent = async (sandbox: Sandbox): Promise<Run> => {
	const run = await agent(runArgumentList(sandbox));
	assert.equal(run.status, 0, run.stderr);
	return run;
};

const guardedEventTextOf = (run: Run): string =>
	eventListOf(run.stdout)
		.filter((event) => event.type !== streamEvent)
		.map((event) => JSON.stringify(event))
		.join("\n");

const editCaseListOf = (caseList: SecretCase[], group: string): EditCase[] =>
	caseList.map((secretCase, position) => ({
		path: `diff/${group}-${position + 1}.txt`,
		text: secretCase.text,
		isRefused: secretCase.secret.length > 0,
	}));

const editStepOf = (editCase: EditCase): Step => ({
	tool: "edit",
	input: {
		path: editCase.path,
		edits: [{ oldText: editOld, newText: editNew }],
	},
});

const assertEditDetail = (editCase: EditCase, detail: unknown): void => {
	const label = JSON.stringify(editCase.text);
	const parsed = EditDetail.parse(detail);
	for (const text of [parsed.diff, parsed.patch]) {
		assert.ok(text.includes(editNew), `${label} ${text}`);
		const lineList = editCase.text.split("\n");
		assert.equal(
			lineList.every((line) => text.includes(line)),
			!editCase.isRefused,
			label,
		);
		assert.equal(text.includes(markPrefix), editCase.isRefused, label);
		const leftList = valueList.filter(
			(value) =>
				countOf(editCase.text, value) > 0 &&
				countOf(text, value) >= countOf(editCase.text, value),
		);
		assert.deepEqual(editCase.isRefused ? leftList : [], [], label);
	}
};

const catStepListOf = (caseList: RedactCase[], group: string): Step[] =>
	caseList.map((_, position) =>
		bashStepOf(`cat /work/redact/${group}-${position + 1}.txt`),
	);

const writeRedactCaseList = (
	sandbox: Sandbox,
	caseList: RedactCase[],
): void => {
	for (const [position, item] of caseList.entries()) {
		writeWorkFile(sandbox, {
			path: `redact/text-${position + 1}.txt`,
			text: `${item.text}\n`,
		});
	}
};

describe("agent secret guard on command output", {
	concurrency: agentRunLimit,
}, () => {
	before(buildImage);

	test("happy case: a bash call that prints a private key reaches the model and the session file with one mark in the place of the key, and a clean output reaches them as it is", async () => {
		await withSandbox(
			[
				bashStepOf("cat /work/key.txt"),
				bashStepOf("echo clean text"),
				{ text: "done" },
			],
			async (sandbox) => {
				writeWorkFile(sandbox, {
					path: "key.txt",
					text: `before line\n${keyText}\nafter line\n`,
				});
				const run = await runAgent(sandbox);
				const [key, clean] = blockListOf(sandbox, idListOf(2));
				assert.equal(textOfBlock(key), `before line\n${keyMark}\nafter line\n`);
				assert.equal(textOfBlock(clean), "clean text\n");
				const session = sessionTextOf(sandbox);
				const eventText = guardedEventTextOf(run);
				for (const line of [...keyBodyList, privateKeyHead, privateKeyTail]) {
					assert.equal(session.includes(line), false, line);
					assert.equal(eventText.includes(line), false, line);
				}
				assert.equal(
					sessionResultOf(sandbox, "toolu_1").content[0]?.text,
					`before line\n${keyMark}\nafter line\n`,
				);
			},
		);
	});

	test("edge case: a secret on the standard error, on the standard output, before an exit code 3 and behind a byte order mark is redacted, and the call that exited with 3 stays failed", async () => {
		await withSandbox(
			[
				bashStepOf("cat /work/aws.txt >&2"),
				bashStepOf("cat /work/aws.txt"),
				bashStepOf("cat /work/aws.txt; exit 3"),
				bashStepOf("echo X=1; cat /work/bom.env"),
				{ text: "done" },
			],
			async (sandbox) => {
				writeWorkFile(sandbox, { path: "aws.txt", text: amazonText });
				writeWorkFile(sandbox, {
					path: "bom.env",
					text: `\uFEFFSTRIPE_SECRET=${stripeValue}\nOTHER=1\n`,
				});
				const run = await runAgent(sandbox);
				const [error, output, failed, bom] = blockListOf(sandbox, idListOf(4));
				assert.equal(textOfBlock(error), amazonRedacted);
				assert.equal(textOfBlock(output), amazonRedacted);
				assert.equal(
					textOfBlock(failed),
					`${amazonRedacted}\n\nCommand exited with code 3`,
				);
				assert.equal(failed?.is_error, true);
				assert.equal(
					textOfBlock(bom),
					`X=1\n\uFEFFSTRIPE_SECRET=${envMark}\nOTHER=1\n`,
				);
				const session = sessionTextOf(sandbox);
				assert.equal(session.includes(amazonKey), false);
				assert.equal(session.includes(stripeValue), false);
				assert.equal(sessionResultOf(sandbox, "toolu_3").isError, true);
				const eventText = guardedEventTextOf(run);
				assert.equal(eventText.includes(amazonKey), false);
				assert.equal(eventText.includes(stripeValue), false);
			},
		);
	});

	test("edge case: a fixture variable reaches the model as it is", async () => {
		const fixtureText = `E2E_PASSWORD=${password}\n`;
		await withSandbox(
			[bashStepOf("cat /work/fixture.env"), { text: "done" }],
			async (sandbox) => {
				writeWorkFile(sandbox, { path: "fixture.env", text: fixtureText });
				await runAgent(sandbox);
				const [fixture] = blockListOf(sandbox, idListOf(1));
				assert.equal(textOfBlock(fixture), fixtureText);
			},
		);
	});

	test("edge case: a cut output is redacted in the content, in details and in the structured content, its full output file is refused, and a long line with no secret passes", async () => {
		const script = [
			'const result = await tools.bash({ command: "cat /work/aws.txt; seq 5000" });',
			"const output = String(result.output);",
			`return { marked: output.includes("aws_key=${amazonMark}"), plain: output.includes("aws_key=AKIA") };`,
		].join("\n");
		await withSandbox(
			[
				bashStepOf(`seq ${lineCount}; cat /work/aws.txt`),
				bashStepOf(`cat /work/aws.txt; seq ${lineCount}`),
				{ tool: "read", input: { path: "{{fullOutputPath}}" } },
				{ tool: "codemode", input: { code: script } },
				bashStepOf("cat /work/long.txt"),
				{ text: "done" },
			],
			async (sandbox) => {
				writeWorkFile(sandbox, { path: "aws.txt", text: amazonText });
				writeWorkFile(sandbox, {
					path: "long.txt",
					text: `-----BEGIN ${"PRIVATE KEY ".repeat(megabyte / 12)}\n`,
				});
				await runAgent(sandbox);
				const [tail, head, full, structured, long] = blockListOf(
					sandbox,
					idListOf(5),
				);
				assert.ok(textOfBlock(tail).includes(`aws_key=${amazonMark}\n`));
				assert.equal(textOfBlock(head).includes("aws_key="), false);
				assert.equal(full?.is_error, true);
				assert.ok(textOfBlock(full).startsWith(readRefused));
				assert.match(textOfBlock(structured), /"marked":\s*true/);
				assert.match(textOfBlock(structured), /"plain":\s*false/);
				assert.equal(textOfBlock(long).includes("error.secret."), false);
				const tailDetail = stringListOf(detailOf(sandbox, "toolu_1")).join(
					"\n",
				);
				assert.ok(tailDetail.includes(`aws_key=${amazonMark}`));
				assert.equal(sessionTextOf(sandbox).includes(amazonKey), false);
			},
		);
	});

	test("edge case: the diff and the patch of an edit are redacted in the session file, and the file holds the change", async () => {
		await withSandbox(
			[
				{
					tool: "edit",
					input: {
						path: "config.txt",
						edits: [{ oldText: editOld, newText: editNew }],
					},
				},
				{ text: "done" },
			],
			async (sandbox) => {
				writeWorkFile(sandbox, {
					path: "config.txt",
					text: `${amazonLine}\n${editOld}\n`,
				});
				await runAgent(sandbox);
				const [edit] = blockListOf(sandbox, idListOf(1));
				assert.notEqual(edit?.is_error, true);
				assert.equal(textOfBlock(edit).includes(markPrefix), false);
				const detail = EditDetail.parse(detailOf(sandbox, "toolu_1"));
				for (const text of [detail.diff, detail.patch]) {
					assert.ok(text.includes(`aws_key=${amazonMark}`), text);
					assert.ok(text.includes(editOld), text);
					assert.ok(text.includes(editNew), text);
				}
				assert.equal(sessionTextOf(sandbox).includes(amazonKey), false);
				assert.equal(
					readFileSync(join(sandbox.work, "config.txt"), "utf8"),
					`${amazonLine}\n${editNew}\n`,
				);
			},
		);
	});

	test("edge case: an output with a NUL byte, and three variables split by NUL bytes, are redacted in the place of the value", async () => {
		const binaryText = `\0\u0001binary\0\nkey = ${amazonKey}\n`;
		const environText = `HOME=/root\0STRIPE_SECRET=${stripeValue}\0PATH=/usr/bin\0`;
		await withSandbox(
			[
				bashStepOf("cat /work/binary.bin"),
				bashStepOf("cat /work/environ"),
				{ text: "done" },
			],
			async (sandbox) => {
				writeWorkFile(sandbox, { path: "binary.bin", text: binaryText });
				writeWorkFile(sandbox, { path: "environ", text: environText });
				await runAgent(sandbox);
				const [binary, environ] = blockListOf(sandbox, idListOf(2));
				assert.equal(
					textOfBlock(binary),
					binaryText.replace(amazonKey, amazonMark),
				);
				assert.equal(
					textOfBlock(environ),
					environText.replace(stripeValue, envMark),
				);
			},
		);
	});

	test("edge case: a read that the guard of 2c lets through is checked too, and a fixture under an exempt path is not taken out", async () => {
		await withSandbox(
			[
				{ tool: "read", input: { path: "e2e/notes.md" } },
				{ tool: "read", input: { path: "e2e/fixture.env" } },
				{
					toolList: [
						{
							tool: "write",
							input: { path: "leak.txt", content: `${amazonLine}\n` },
						},
						{ tool: "read", input: { path: "leak.txt" } },
					],
				},
				{ text: "done" },
			],
			async (sandbox) => {
				writeWorkFile(sandbox, { path: ".env", text: `${amazonLine}\n` });
				writeWorkFile(sandbox, { path: "leak.txt", text: "clean text\n" });
				writeWorkFile(sandbox, {
					path: "e2e/fixture.env",
					text: `${amazonLine}\n`,
				});
				symlinkSync("../.env", join(sandbox.work, "e2e", "notes.md"));
				await runAgent(sandbox);
				const [link, fixture, read] = blockListOf(sandbox, [
					"toolu_1",
					"toolu_2",
					"toolu_3_2",
				]);
				assert.equal(link?.is_error, true);
				assert.ok(textOfBlock(link).startsWith(readRefused));
				assert.equal(textOfBlock(fixture), `${amazonLine}\n`);
				assert.equal(textOfBlock(read).includes(amazonKey), false);
				assert.equal(
					JSON.stringify(sessionResultOf(sandbox, "toolu_3_2")).includes(
						amazonKey,
					),
					false,
				);
			},
		);
	});

	test("edge case: the redaction matches the detection, in the diff of each case of 2c, in each text of a value and of a key, and in a JSON output", async () => {
		const editCaseList = [
			...editCaseListOf(kindCaseList, "kind"),
			...editCaseListOf(fixtureValueCaseList, "value"),
			...editCaseListOf(fixtureVariableCaseList, "variable"),
			...editCaseListOf(
				noSecretTextList.map((text) => ({ text, secret: [] })),
				"plain",
			),
		];
		const redactCaseList = [
			...valueRedactCaseList,
			...keyRedactCaseList,
			...jsonRedactCaseList,
		];
		await withSandbox(
			[
				...editCaseList.map(editStepOf),
				...catStepListOf(redactCaseList, "text"),
				{ text: "done" },
			],
			async (sandbox) => {
				for (const item of editCaseList) {
					writeWorkFile(sandbox, {
						path: item.path,
						text: `${item.text}\n${editOld}\n`,
					});
				}
				writeRedactCaseList(sandbox, redactCaseList);
				await runAgent(sandbox);
				for (const [position, item] of editCaseList.entries()) {
					assertEditDetail(item, detailOf(sandbox, `toolu_${position + 1}`));
				}
				const idList = redactCaseList.map(
					(_, position) => `toolu_${editCaseList.length + position + 1}`,
				);
				const blockList = blockListOf(sandbox, idList);
				for (const [position, item] of redactCaseList.entries()) {
					assert.equal(
						textOfBlock(blockList[position]),
						`${item.redacted}\n`,
						JSON.stringify(item.text),
					);
				}
				for (const item of jsonRedactCaseList) {
					assert.doesNotThrow(() => JSON.parse(item.redacted));
				}
			},
		);
	});
});
