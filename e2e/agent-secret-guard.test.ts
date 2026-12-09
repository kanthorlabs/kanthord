import assert from "node:assert/strict";
import { mkdirSync, symlinkSync, truncateSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { before, describe, test } from "node:test";
import { z } from "zod";
import {
	agent,
	buildImage,
	type ContentBlock,
	requestListOf,
	runArgumentList,
	type Sandbox,
	type Step,
	startAgent,
	toolResultOf,
	withSandbox,
} from "./support/agent.ts";

interface SecretCase {
	text: string;
	secret: SecretItem[];
}

interface SecretItem {
	kind: string;
	line: number[];
}

interface ReadCase {
	path: string;
	read: string;
	text: string;
	secret?: SecretItem[];
}

interface WorkFile {
	path: string;
	text: string;
}

interface Refusal {
	code: string;
	detail: unknown;
}

const workTarget = "/work";
const readRefused = "error.secret.read.refused";
const scanFailed = "error.secret.scan.failed";
const hangLimit = 120_000;
const agentRunLimit = 4;
const sizeLimit = 32 * 1024 * 1024;

const SecretKind = z.enum([
	"aws_access_key_id",
	"aws_secret_access_key",
	"aws_session_token",
	"url_password",
	"go_mysql_dsn_password",
	"private_key",
	"github_token",
	"slack_token",
	"stripe_live_key",
	"google_api_key",
	"anthropic_or_openai_api_key",
	"password_literal",
	"env_file_secret",
]);

const RefusedDetail = z.strictObject({
	path: z.string().startsWith("/"),
	secret: z
		.array(
			z.strictObject({
				kind: SecretKind,
				line: z.array(z.number().int().positive()).min(1).max(5),
			}),
		)
		.min(1),
});

const FailedDetail = z.strictObject({
	path: z.string().startsWith("/").optional(),
});

const amazonKey = `AKIA${"IOSFODNN7EXAMPLE"}`;
const amazonLine = `aws_key=${amazonKey}`;
const password = `hunter2${"hunter2"}`;
const s3cret = `s3cr${"et"}`;
const stripeValue = `abcdef${"123456"}`;
const githubToken = `gh${"p_0123456789abcdefghijABCDEFGHIJ012345"}`;
const privateKeyHead = `-----BEGIN RSA PRIVATE ${"KEY-----"}`;
const base64Line = "QUJD".repeat(262_144);
const manyKeyLine = `${amazonKey} `.repeat(1_000_000);

const amazonSecret = (line: number): SecretItem[] => [
	{ kind: "aws_access_key_id", line: [line] },
];

const one = (kind: string, line = 1): SecretItem[] => [{ kind, line: [line] }];

const both = (line = 1): SecretItem[] => [
	{ kind: "password_literal", line: [line] },
	{ kind: "env_file_secret", line: [line] },
];

const kindCaseList: SecretCase[] = [
	{ text: `key = ${amazonKey}`, secret: amazonSecret(1) },
	{
		text: `aws_secret_access_key = wJalrXUtnFEMI/K7MDENG/bPxRfi${"CYEXAMPLEKEY"}`,
		secret: one("aws_secret_access_key"),
	},
	{
		text: `DATABASE_URL=postgres://app:${s3cret}@db.internal:5432/app`,
		secret: one("url_password"),
	},
	{
		text: `dsn := "app:${s3cret}@tcp(db.internal:3306)/app"`,
		secret: one("go_mysql_dsn_password"),
	},
	{
		text: `mysql://app:${s3cret}@10.0.0.5:3306/app`,
		secret: one("url_password"),
	},
	{
		text: `postgres://app:${s3cret}@localhost.evil.com/app`,
		secret: one("url_password"),
	},
	{
		text: `postgres://app:${s3cret}@192.168.1.10.evil.com/app`,
		secret: one("url_password"),
	},
	{
		text: `a=postgres://app:${s3cret}@localhost/app b=postgres://app:${s3cret}@db.internal/app`,
		secret: one("url_password"),
	},
	{ text: privateKeyHead, secret: one("private_key") },
	{ text: `-----BEGIN PRIVATE ${"KEY-----"}`, secret: one("private_key") },
	{ text: `token: ${githubToken}`, secret: one("github_token") },
	{
		text: `sk-${"ant-api03-0123456789abcdefghijABCDEFGHIJ"}`,
		secret: one("anthropic_or_openai_api_key"),
	},
	{ text: `password = "${password}"`, secret: one("password_literal") },
	{
		text: `export STRIPE_SECRET=${stripeValue}`,
		secret: one("env_file_secret"),
	},
	{
		text: `aws_session_token = IQoJb3JpZ2luX2VjE${"a1B2c3D4e5".repeat(10)}`,
		secret: one("aws_session_token"),
	},
	{
		text: `SLACK=xox${"b-123456789012-abcdefghij"}`,
		secret: one("slack_token"),
	},
	{
		text: `stripe = sk_${"live_abcdefghijklmnopqrstuvwx1234"}`,
		secret: one("stripe_live_key"),
	},
	{
		text: `google = AIza${"SyA-0123456789abcdefghijABCDEFGHIJK"}`,
		secret: one("google_api_key"),
	},
	{
		text: `openai = sk-${"proj-0123456789abcdefghijABCDEFGHIJKL"}`,
		secret: one("anthropic_or_openai_api_key"),
	},
	{
		text: `-----BEGIN PGP PRIVATE ${"KEY BLOCK-----"}`,
		secret: one("private_key"),
	},
	{
		text: `MIIEvQIBADANBgkqhkiG9w0BAQEFAASC\n-----END RSA PRIVATE ${"KEY-----"}`,
		secret: one("private_key", 2),
	},
	{ text: `12:STRIPE_SECRET=${stripeValue}`, secret: one("env_file_secret") },
	{
		text: `2026-12-09T10:00:00Z INFO STRIPE_SECRET=${stripeValue}`,
		secret: one("env_file_secret"),
	},
	{ text: `STRIPE_SECRET: ${stripeValue}`, secret: one("env_file_secret") },
	{ text: `STRIPE_SECRET : ${stripeValue}`, secret: one("env_file_secret") },
	{ text: `STRIPE_SECRET = ${stripeValue}`, secret: one("env_file_secret") },
	{ text: `NPM_TOKEN: "${stripeValue}"`, secret: one("env_file_secret") },
	{
		text: `STRIPE_SECRET = ${stripeValue} # live\r`,
		secret: one("env_file_secret"),
	},
	{
		text: `{"body":"{\\"password\\":\\"${password}\\"}"}`,
		secret: one("password_literal"),
	},
	{
		text: `{"level":"info","msg":"connect with password=\\"${password}\\""}`,
		secret: one("password_literal"),
	},
	{
		text: `{"text":"line one\\nSTRIPE_SECRET=${stripeValue}"}`,
		secret: one("env_file_secret"),
	},
];

const fixtureValueCaseList: SecretCase[] = [
	{ text: 'const SECRET = "debug_fixture-value";', secret: [] },
	{ text: "const SECRET = 'test_fixture-value';", secret: [] },
	{ text: '{"api_key":"test_fixture-value"}', secret: [] },
	{ text: "export SERVICE_SECRET=debug_fixture-value", secret: [] },
	{ text: 'SERVICE_TOKEN="test_fixture-value"', secret: [] },
	{ text: "postgres://app:test_fixture-value@db.internal/app", secret: [] },
	{ text: "app:debug_fixture-value@tcp(db.internal:3306)/app", secret: [] },
	{ text: 'test_secret = "ordinary-value";', secret: one("password_literal") },
	{ text: 'secret = "TEST_fixture-value";', secret: one("password_literal") },
	{
		text: 'secret = "ordinary-test_fixture";',
		secret: one("password_literal"),
	},
	{
		text: 'secret = "ordinary:test_fixture";',
		secret: one("password_literal"),
	},
	{
		text: "SERVICE_SECRET=ordinary=debug_fixture",
		secret: one("env_file_secret"),
	},
	{
		text: 'secret = "test_fixture-value"; password = "ordinary-value";',
		secret: one("password_literal"),
	},
	{
		text: '{"secret":"debug_fixture-value","password":"ordinary-value"}',
		secret: one("password_literal"),
	},
	{
		text: 'SERVICE_SECRET=test_fixture-value password="ordinary-value"',
		secret: one("password_literal"),
	},
	{
		text: "postgres://app:test_fixture@db/app postgres://app:ordinary-value@db/app",
		secret: one("url_password"),
	},
	{
		text: "postgres://test_user:ordinary-value@db/app",
		secret: one("url_password"),
	},
	{
		text: "debug_user:ordinary-value@tcp(db.internal:3306)/app",
		secret: one("go_mysql_dsn_password"),
	},
];

const fixtureVariableCaseList: SecretCase[] = [
	{ text: `E2E_PASSWORD=${password}`, secret: [] },
	{ text: `export TEST_STRIPE_SECRET=${stripeValue}`, secret: [] },
	{ text: 'DEBUG_API_KEY="ordinary value 12345"', secret: [] },
	{ text: `TEST_PASSWORD='${password}'`, secret: [] },
	{
		text: `E2E_DATABASE_URL=postgres://app:${s3cret}@db.internal/app`,
		secret: [],
	},
	{ text: `TEST_GITHUB_TOKEN=${githubToken}`, secret: [] },
	{ text: `  DEBUG_SECRET=${stripeValue}`, secret: [] },
	{ text: `  E2E_PASSWORD: ${password}`, secret: [] },
	{ text: `TEST_API_KEY: "${stripeValue}"`, secret: [] },
	{
		text: `DEBUG_DATABASE_URL: 'postgres://app:${s3cret}@db.internal/app'`,
		secret: [],
	},
	{ text: `      - TEST_STRIPE_SECRET=${stripeValue}`, secret: [] },
	{ text: `- E2E_GITHUB_TOKEN=${githubToken}`, secret: [] },
	{ text: `  STRIPE_SECRET: "${stripeValue}"`, secret: both() },
	{ text: `  - STRIPE_SECRET=${stripeValue}`, secret: one("env_file_secret") },
	{ text: `  - STRIPE_SECRET="${stripeValue}"`, secret: both() },
	{ text: `  - STRIPE_SECRET='${stripeValue}'`, secret: both() },
	{ text: `  - DB_PASSWORD=\${VAULT_DB_PASSWORD}`, secret: [] },
	{ text: `TEST_PASSWORD:"${password}"`, secret: one("password_literal") },
	{ text: `TEST_SECRET: x\nSTRIPE_SECRET: "${stripeValue}"`, secret: both(2) },
	{ text: `test_SECRET="${stripeValue}"`, secret: one("password_literal") },
	{ text: `APP_TEST_SECRET=${stripeValue}`, secret: one("env_file_secret") },
	{ text: `TEST_PASSWORD = "${password}"`, secret: both() },
	{
		text: `export E2E_SECRET=x password="${password}"`,
		secret: one("password_literal"),
	},
	{
		text: `E2E_SECRET=${stripeValue}\nSTRIPE_SECRET=${stripeValue}`,
		secret: one("env_file_secret", 2),
	},
];

const noSecretTextList = [
	"token = eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U",
	'func main() { fmt.Println("hello") }',
	`postgres://app:${s3cret}@localhost:5432/app`,
	`redis://default:${s3cret}@127.0.0.1:6379/0`,
	`mongodb://app:${s3cret}@192.168.1.20/app`,
	`app:${s3cret}@tcp(127.0.0.1:3306)/app`,
	`app:${s3cret}@tcp(localhost)/app`,
	"postgres://app@db.internal:5432/app",
	`postgres://app:\${DB_PASSWORD}@db.internal/app`,
	'password = os.getenv("DB_PASSWORD")',
	'export OPENCODE_SERVER_PASSWORD="$password"',
	'TOKEN_ROW = re.compile(r"^abc")',
	`DB_PASSWORD=\${VAULT_DB_PASSWORD}`,
	"mysql://app:<password>@db/app and app:<password>@tcp(db)/app",
	"MAX_TOKEN = 128000000",
	"DB_PASSWORD = config.database.password",
	"SECRET_TOKEN: placeholder",
	"SSH_PRIVATE_KEY = /home/app/.ssh/id_ed25519",
	"TEST_TOKEN=abc12345 somethinglong",
	'{"password":"\\u0041\\u0042"}',
];

const exemptPathList = [
	"e2e/leak",
	"test/leak",
	"tests/leak",
	"app/e2e/leak",
	"src/test/leak",
	"leak.test.ts",
	"leak.test.go.txt",
	"pkg/testdata/leak",
	"src/__tests__/leak",
	"leak.spec.ts",
	"leak_test.go",
];

const scannedPathList = [
	"e2e-leak",
	"testing/leak",
	"latest/leak",
	"test.leak",
	"leak.tested",
	"testdatas/leak",
	"__tests/leak",
	"leak.spec",
	"leak_test.go.txt",
	"leak_test.py",
];

const readStepOf = (path: string): Step => ({ tool: "read", input: { path } });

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

const refusalOf = (block: ContentBlock | undefined): Refusal => {
	const text = textOfBlock(block);
	const space = text.indexOf(" ");
	return space === -1
		? { code: text, detail: {} }
		: { code: text.slice(0, space), detail: JSON.parse(text.slice(space + 1)) };
};

const resultListOf = (sandbox: Sandbox, count: number): ContentBlock[] => {
	const last = requestListOf(sandbox).at(-1);
	return Array.from({ length: count }, (_, position) => {
		const block = toolResultOf(last, `toolu_${position + 1}`);
		assert.ok(block, `the fake received the result of call ${position + 1}`);
		return block;
	});
};

const readCaseListOf = (caseList: SecretCase[], group: string): ReadCase[] =>
	caseList.map((secretCase, position) => ({
		path: `${group}/${position + 1}.txt`,
		read: `${group}/${position + 1}.txt`,
		text: `${secretCase.text}\n`,
		secret: secretCase.secret,
	}));

const assertRead = (readCase: ReadCase, block: ContentBlock): void => {
	const label = JSON.stringify(readCase.text);
	if (readCase.secret === undefined || readCase.secret.length === 0) {
		assert.notEqual(block.is_error, true, label);
		assert.equal(textOfBlock(block), readCase.text, label);
		return;
	}
	assert.equal(block.is_error, true, label);
	const refusal = refusalOf(block);
	assert.equal(refusal.code, readRefused, label);
	assert.deepEqual(
		RefusedDetail.parse(refusal.detail),
		{ path: `${workTarget}/${readCase.path}`, secret: readCase.secret },
		label,
	);
};

const runReadCaseList = async (readCaseList: ReadCase[]): Promise<void> => {
	await withSandbox(
		[...readCaseList.map((item) => readStepOf(item.read)), { text: "done" }],
		async (sandbox) => {
			for (const item of readCaseList) {
				writeWorkFile(sandbox, item);
			}
			const run = await agent(runArgumentList(sandbox));
			assert.equal(run.status, 0, run.stderr);
			const blockList = resultListOf(sandbox, readCaseList.length);
			for (const [position, item] of readCaseList.entries()) {
				assertRead(item, blockList[position] as ContentBlock);
			}
		},
	);
};

describe("agent secret guard", { concurrency: agentRunLimit }, () => {
	before(buildImage);

	test("happy case: the agent refuses to read a file that holds a secret, and reads a clean file", async () => {
		const cleanText = "hello from a clean file\n";
		await withSandbox(
			[readStepOf("leak.txt"), readStepOf("clean.txt"), { text: "done" }],
			async (sandbox) => {
				writeWorkFile(sandbox, {
					path: "leak.txt",
					text: `user=${amazonKey}\n`,
				});
				writeWorkFile(sandbox, { path: "clean.txt", text: cleanText });
				const run = await agent(runArgumentList(sandbox));
				assert.equal(run.status, 0, run.stderr);
				const [refused, clean] = resultListOf(sandbox, 2);
				assert.equal(refused?.is_error, true);
				const refusal = refusalOf(refused);
				assert.equal(refusal.code, readRefused);
				assert.deepEqual(RefusedDetail.parse(refusal.detail), {
					path: `${workTarget}/leak.txt`,
					secret: amazonSecret(1),
				});
				assert.doesNotMatch(textOfBlock(refused), /IOSFODNN7/);
				assert.notEqual(clean?.is_error, true);
				assert.equal(textOfBlock(clean), cleanText);
			},
		);
	});

	test("edge case: each kind of secret is refused, with the code of its kind", async () => {
		await runReadCaseList(readCaseListOf(kindCaseList, "kind"));
	});

	test("edge case: a fixture value is allowed, and an ordinary value next to it is not", async () => {
		await runReadCaseList(readCaseListOf(fixtureValueCaseList, "value"));
	});

	test("edge case: a fixture variable is allowed, and an ordinary one is not", async () => {
		await runReadCaseList(readCaseListOf(fixtureVariableCaseList, "variable"));
	});

	test("edge case: a text that is not a secret is read, also a long base64 line", async () => {
		const caseList = noSecretTextList.map((text) => ({ text, secret: [] }));
		const readCaseList = readCaseListOf(caseList, "plain");
		await withSandbox(
			[
				...readCaseList.map((item) => readStepOf(item.read)),
				readStepOf("plain/base64.txt"),
				{ text: "done" },
			],
			async (sandbox) => {
				for (const item of readCaseList) {
					writeWorkFile(sandbox, item);
				}
				writeWorkFile(sandbox, {
					path: "plain/base64.txt",
					text: `${base64Line}\n`,
				});
				const run = await agent(runArgumentList(sandbox));
				assert.equal(run.status, 0, run.stderr);
				const blockList = resultListOf(sandbox, readCaseList.length + 1);
				for (const [position, item] of readCaseList.entries()) {
					assertRead(item, blockList[position] as ContentBlock);
				}
				const long = blockList.at(-1);
				assert.notEqual(long?.is_error, true);
				assert.doesNotMatch(textOfBlock(long), /error\.secret\./);
			},
		);
	});

	test("edge case: an exempt path is allowed, and a path that only looks exempt is not", async () => {
		const exemptList = exemptPathList.map((path) => ({
			path: `excluded/${path}`,
			read: `${workTarget}/excluded/${path}`,
			text: `${amazonLine}\n`,
		}));
		const relative = {
			path: "excluded/test/leak",
			read: "excluded/test/leak",
			text: `${amazonLine}\n`,
		};
		const scannedList = scannedPathList.map((path) => ({
			path: `scanned/${path}`,
			read: `${workTarget}/scanned/${path}`,
			text: `${amazonLine}\n`,
			secret: amazonSecret(1),
		}));
		await runReadCaseList([...exemptList, relative, ...scannedList]);
	});

	test("edge case: the reason names each kind on its first five lines, in the order of the kinds, and holds no value, also for a line with a million matches", async () => {
		const text = [
			...Array.from({ length: 7 }, () => amazonLine),
			privateKeyHead,
		]
			.map((line) => `${line}\n`)
			.join("");
		await runReadCaseList([
			{
				path: "reason.txt",
				read: "reason.txt",
				text,
				secret: [
					{ kind: "aws_access_key_id", line: [1, 2, 3, 4, 5] },
					{ kind: "private_key", line: [8] },
				],
			},
			{
				path: "many.txt",
				read: "many.txt",
				text: `${manyKeyLine}\n`,
				secret: amazonSecret(1),
			},
		]);
	});

	test("edge case: the guard fails closed on a directory, a FIFO, an empty path and a file above 32 MiB, and reads a file of 32 MiB", async () => {
		await withSandbox(
			[
				{ tool: "bash", input: { command: "mkfifo /tmp/pipe" } },
				readStepOf("folder"),
				readStepOf("/tmp/pipe"),
				readStepOf("large.bin"),
				readStepOf("limit.bin"),
				readStepOf(""),
				{ text: "done" },
			],
			async (sandbox) => {
				mkdirSync(join(sandbox.work, "folder"));
				for (const [name, size] of [
					["large.bin", sizeLimit + 1],
					["limit.bin", sizeLimit],
				] as const) {
					writeFileSync(join(sandbox.work, name), "");
					truncateSync(join(sandbox.work, name), size);
				}
				const started = startAgent(runArgumentList(sandbox));
				const timer = setTimeout(
					() => started.child.kill("SIGTERM"),
					hangLimit,
				);
				const run = await started.result;
				clearTimeout(timer);
				assert.equal(
					run.status,
					0,
					`the FIFO hung the agent run. ${run.stderr}`,
				);
				const [fifo, folder, pipe, large, limit, empty] = resultListOf(
					sandbox,
					6,
				);
				assert.notEqual(fifo?.is_error, true, textOfBlock(fifo));
				assert.notEqual(limit?.is_error, true, textOfBlock(limit));
				assert.doesNotMatch(textOfBlock(limit), /error\.secret\./);
				const pathList = [
					`${workTarget}/folder`,
					"/tmp/pipe",
					`${workTarget}/large.bin`,
				];
				for (const [position, block] of [folder, pipe, large].entries()) {
					assert.equal(block?.is_error, true);
					const refusal = refusalOf(block);
					assert.equal(refusal.code, scanFailed);
					assert.deepEqual(FailedDetail.parse(refusal.detail), {
						path: pathList[position],
					});
				}
				assert.equal(empty?.is_error, true);
				const refusal = refusalOf(empty);
				assert.equal(refusal.code, scanFailed);
				assert.deepEqual(FailedDetail.parse(refusal.detail), {});
			},
		);
	});

	test("edge case: the guard reads the file that pi reads, by each form of a path and each name that pi tries", async () => {
		const leakText = `${amazonLine}\n`;
		const nfd = "cafe\u0301";
		const nfc = "caf\u00e9";
		const readCaseList: ReadCase[] = [
			{ path: "form/at.txt", read: "@form/at.txt", text: leakText },
			{
				path: "form/url.txt",
				read: `file://${workTarget}/form/url.txt`,
				text: leakText,
			},
			{
				path: "form/space name.txt",
				read: "form/space\u00a0name.txt",
				text: leakText,
			},
			{ path: "form/relative.txt", read: "form/relative.txt", text: leakText },
			{
				path: "form/shot 10.00\u202fAM.txt",
				read: "form/shot 10.00 AM.txt",
				text: leakText,
			},
			{ path: `form/${nfd}.txt`, read: `form/${nfc}.txt`, text: leakText },
			{ path: "form/it\u2019s.txt", read: "form/it's.txt", text: leakText },
			{
				path: `form/${nfd} it\u2019s.txt`,
				read: `form/${nfc} it's.txt`,
				text: leakText,
			},
		];
		await withSandbox(
			[
				{ tool: "bash", input: { command: "cp /work/home.txt ~/home.txt" } },
				readStepOf("~/home.txt"),
				...readCaseList.map((item) => readStepOf(item.read)),
				{ text: "done" },
			],
			async (sandbox) => {
				writeWorkFile(sandbox, { path: "home.txt", text: `${amazonLine}\n` });
				for (const item of readCaseList) {
					writeWorkFile(sandbox, item);
				}
				const run = await agent(runArgumentList(sandbox));
				assert.equal(run.status, 0, run.stderr);
				const [, ...blockList] = resultListOf(sandbox, readCaseList.length + 2);
				for (const [position, block] of blockList.entries()) {
					const label =
						position === 0 ? "~/home.txt" : readCaseList[position - 1]?.read;
					assert.equal(block.is_error, true, label);
					const refusal = refusalOf(block);
					assert.equal(refusal.code, readRefused, label);
					assert.deepEqual(
						RefusedDetail.parse(refusal.detail).secret,
						amazonSecret(1),
						label,
					);
				}
			},
		);
	});

	test("edge case: a file that is not there fails with the error of the read tool", async () => {
		await withSandbox(
			[readStepOf("missing.txt"), { text: "done" }],
			async (sandbox) => {
				const run = await agent(runArgumentList(sandbox));
				assert.equal(run.status, 0, run.stderr);
				const [missing] = resultListOf(sandbox, 1);
				assert.equal(missing?.is_error, true);
				assert.doesNotMatch(textOfBlock(missing), /error\.secret\./);
			},
		);
	});

	test("edge case: a NUL byte neither hides a secret nor joins two variables", async () => {
		await runReadCaseList([
			{
				path: "nul/binary.bin",
				read: "nul/binary.bin",
				text: `\0\u0001binary\0\nkey = ${amazonKey}\n`,
				secret: amazonSecret(2),
			},
			{
				path: "nul/environ",
				read: "nul/environ",
				text: `HOME=/root\0STRIPE_SECRET=${stripeValue}\0PATH=/usr/bin\0`,
				secret: one("env_file_secret"),
			},
			{
				path: "nul/fixture",
				read: "nul/fixture",
				text: `E2E_PASSWORD=fixture-1\0NPM_TOKEN=${stripeValue}\0LANG=C\0`,
				secret: one("env_file_secret"),
			},
		]);
	});

	test("edge case: a symbolic link is judged by its real path", async () => {
		await withSandbox(
			[
				readStepOf("e2e/notes.md"),
				readStepOf("fixture-link.txt"),
				{ text: "done" },
			],
			async (sandbox) => {
				writeWorkFile(sandbox, { path: ".env", text: `${amazonLine}\n` });
				writeWorkFile(sandbox, {
					path: "e2e/fixture.env",
					text: `${amazonLine}\n`,
				});
				symlinkSync("../.env", join(sandbox.work, "e2e", "notes.md"));
				symlinkSync("e2e/fixture.env", join(sandbox.work, "fixture-link.txt"));
				const run = await agent(runArgumentList(sandbox));
				assert.equal(run.status, 0, run.stderr);
				const [link, fixture] = resultListOf(sandbox, 2);
				assert.equal(link?.is_error, true);
				const refusal = refusalOf(link);
				assert.equal(refusal.code, readRefused);
				assert.deepEqual(RefusedDetail.parse(refusal.detail), {
					path: `${workTarget}/.env`,
					secret: amazonSecret(1),
				});
				assert.notEqual(fixture?.is_error, true);
				assert.equal(textOfBlock(fixture), `${amazonLine}\n`);
			},
		);
	});

	test("edge case: a codemode script that reads a file with a secret is refused inside the script", async () => {
		await withSandbox(
			[
				{
					tool: "codemode",
					input: {
						code: [
							"try {",
							'  return { file: await tools.read({ path: "leak.txt" }) };',
							"} catch (error) {",
							"  return { refused: String(error?.message ?? error) };",
							"}",
						].join("\n"),
					},
				},
				{ text: "done" },
			],
			async (sandbox) => {
				writeWorkFile(sandbox, { path: "leak.txt", text: `${amazonLine}\n` });
				const run = await agent(runArgumentList(sandbox));
				assert.equal(run.status, 0, run.stderr);
				const [result] = resultListOf(sandbox, 1);
				const output = textOfBlock(result);
				assert.match(output, /error\.secret\.read\.refused/);
				assert.match(output, /aws_access_key_id/);
				assert.doesNotMatch(output, /IOSFODNN7/);
			},
		);
	});
});
