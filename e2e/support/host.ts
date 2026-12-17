import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { Sandbox } from "./sandbox.ts";

export interface FakePlace {
	bin: string;
	ghLog: string;
	ghPr: string;
	ghBody: string;
	ghToken: string;
	sshLog: string;
}

const fakeGh = resolve(import.meta.dirname, "..", "fake", "gh.ts");
const fakeSsh = resolve(import.meta.dirname, "..", "fake", "ssh.ts");

interface ProgramParams {
	name: string;
	file: string;
	env: Record<string, string>;
}

const writeProgram = (bin: string, params: ProgramParams): void => {
	const exportList = Object.entries(params.env).map(
		([name, value]) => `export ${name}="${value}"\n`,
	);
	writeFileSync(
		join(bin, params.name),
		`#!/bin/sh\n${exportList.join("")}exec "${process.execPath}" "${params.file}" "$@"\n`,
	);
	chmodSync(join(bin, params.name), 0o755);
};

export const fakePlaceOf = (sandbox: Sandbox, remote: string): FakePlace => {
	const directory = join(sandbox.directory, "host");
	const bin = join(directory, "bin");
	mkdirSync(bin, { recursive: true });
	const place = {
		bin,
		ghLog: join(directory, "gh.log"),
		ghPr: join(directory, "pr.json"),
		ghBody: join(directory, "body.md"),
		ghToken: join(directory, "token.log"),
		sshLog: join(directory, "ssh.log"),
	};
	writeProgram(bin, { name: "gh", file: fakeGh, env: {} });
	writeProgram(bin, {
		name: "ssh",
		file: fakeSsh,
		env: { FAKE_SSH_LOG: place.sshLog, FAKE_SSH_REMOTE: remote },
	});
	return place;
};
