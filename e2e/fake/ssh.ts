import { spawnSync } from "node:child_process";
import { appendFileSync } from "node:fs";

const argumentList = process.argv.slice(2);
const remoteCommand = argumentList.at(-1) ?? "";
const nameEnd = remoteCommand.indexOf(" ");
const name = remoteCommand.slice(0, nameEnd);
const quotedPath = remoteCommand.slice(nameEnd + 1);
const path = quotedPath.slice(1, -1);
const serviceByName: Record<string, string> = {
	"git-upload-pack": "upload-pack",
	"git-receive-pack": "receive-pack",
};

appendFileSync(
	process.env.FAKE_SSH_LOG ?? "",
	`${JSON.stringify({ argumentList, name, path, agent: process.env.SSH_AUTH_SOCK ?? null })}\n`,
);

const service = Object.hasOwn(serviceByName, name)
	? serviceByName[name]
	: undefined;
if (service === undefined) {
	console.error(`fake ssh: ${name} is refused`);
	process.exit(128);
}

const result = spawnSync(
	"git",
	[service ?? "", process.env.FAKE_SSH_REMOTE ?? ""],
	{ stdio: "inherit" },
);
process.exit(result.status ?? 128);
