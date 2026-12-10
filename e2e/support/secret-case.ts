export interface SecretCase {
	text: string;
	secret: SecretItem[];
}

export interface SecretItem {
	kind: string;
	line: number[];
}

export const amazonKey = `AKIA${"IOSFODNN7EXAMPLE"}`;
export const amazonLine = `aws_key=${amazonKey}`;
export const password = `hunter2${"hunter2"}`;
export const s3cret = `s3cr${"et"}`;
export const stripeValue = `abcdef${"123456"}`;
export const githubToken = `gh${"p_0123456789abcdefghijABCDEFGHIJ012345"}`;
export const privateKeyHead = `-----BEGIN RSA PRIVATE ${"KEY-----"}`;
export const amazonSecretKey = `wJalrXUtnFEMI/K7MDENG/bPxRfi${"CYEXAMPLEKEY"}`;
export const anthropicKey = `sk-${"ant-api03-0123456789abcdefghijABCDEFGHIJ"}`;
export const amazonSessionToken = `IQoJb3JpZ2luX2VjE${"a1B2c3D4e5".repeat(10)}`;
export const slackToken = `xox${"b-123456789012-abcdefghij"}`;
export const stripeLiveKey = `sk_${"live_abcdefghijklmnopqrstuvwx1234"}`;
export const googleKey = `AIza${"SyA-0123456789abcdefghijABCDEFGHIJK"}`;
export const openaiKey = `sk-${"proj-0123456789abcdefghijABCDEFGHIJKL"}`;
export const pgpKeyHead = `-----BEGIN PGP PRIVATE ${"KEY BLOCK-----"}`;
export const keyBodyLine = `MIIEvQIBADANBgkqhkiG9w0BAQEFAASC`;
export const bareKeyHead = `-----BEGIN PRIVATE ${"KEY-----"}`;
export const privateKeyTail = `-----END RSA PRIVATE ${"KEY-----"}`;
export const valueList = [
	amazonKey,
	amazonSecretKey,
	amazonSessionToken,
	password,
	s3cret,
	stripeValue,
	githubToken,
	anthropicKey,
	slackToken,
	stripeLiveKey,
	googleKey,
	openaiKey,
	privateKeyHead,
	privateKeyTail,
	pgpKeyHead,
	bareKeyHead,
	keyBodyLine,
];

export const amazonSecret = (line: number): SecretItem[] => [
	{ kind: "aws_access_key_id", line: [line] },
];

export const one = (kind: string, line = 1): SecretItem[] => [
	{ kind, line: [line] },
];

export const both = (line = 1): SecretItem[] => [
	{ kind: "password_literal", line: [line] },
	{ kind: "env_file_secret", line: [line] },
];

export const kindCaseList: SecretCase[] = [
	{ text: `key = ${amazonKey}`, secret: amazonSecret(1) },
	{
		text: `aws_secret_access_key = ${amazonSecretKey}`,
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
	{ text: bareKeyHead, secret: one("private_key") },
	{ text: `token: ${githubToken}`, secret: one("github_token") },
	{
		text: anthropicKey,
		secret: one("anthropic_or_openai_api_key"),
	},
	{ text: `password = "${password}"`, secret: one("password_literal") },
	{
		text: `export STRIPE_SECRET=${stripeValue}`,
		secret: one("env_file_secret"),
	},
	{
		text: `aws_session_token = ${amazonSessionToken}`,
		secret: one("aws_session_token"),
	},
	{
		text: `SLACK=${slackToken}`,
		secret: one("slack_token"),
	},
	{
		text: `stripe = ${stripeLiveKey}`,
		secret: one("stripe_live_key"),
	},
	{
		text: `google = ${googleKey}`,
		secret: one("google_api_key"),
	},
	{
		text: `openai = ${openaiKey}`,
		secret: one("anthropic_or_openai_api_key"),
	},
	{
		text: pgpKeyHead,
		secret: one("private_key"),
	},
	{
		text: `${keyBodyLine}\n${privateKeyTail}`,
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

export const fixtureValueCaseList: SecretCase[] = [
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

export const fixtureVariableCaseList: SecretCase[] = [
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

export const noSecretTextList = [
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
