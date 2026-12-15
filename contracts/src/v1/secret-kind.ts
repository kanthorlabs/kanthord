import { z } from "zod";

export const SecretKind = {
	awsAccessKeyId: "aws_access_key_id",
	awsSecretAccessKey: "aws_secret_access_key",
	awsSessionToken: "aws_session_token",
	urlPassword: "url_password",
	goMysqlDsnPassword: "go_mysql_dsn_password",
	privateKey: "private_key",
	githubToken: "github_token",
	slackToken: "slack_token",
	stripeLiveKey: "stripe_live_key",
	googleApiKey: "google_api_key",
	anthropicOrOpenaiApiKey: "anthropic_or_openai_api_key",
	passwordLiteral: "password_literal",
	envFileSecret: "env_file_secret",
} as const;

export type SecretKind = (typeof SecretKind)[keyof typeof SecretKind];

export const redactedPrefix = "redacted.secret.";

export const redactedMarkOf = (kind: SecretKind): string =>
	`${redactedPrefix}${z.parse(z.enum(SecretKind), kind)}`;

export const kindOrder: SecretKind[] = Object.values(SecretKind);
