import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { runProgram } from "./support/process/run.ts";

const listArgument = (script: string) => [
	"--input-type=module",
	"--eval",
	script,
];

const longScript = `
	process.stdout.write("a".repeat(300_000));
	process.stderr.write(process.env.PATH);
	process.exitCode = 3;
`;

const echoScript = `
	import { text } from "node:stream/consumers";
	const input = await text(process.stdin);
	const { ONLY: only, PATH: path } = process.env;
	process.stdout.write(JSON.stringify({ input, only, path, cwd: process.cwd() }));
`;

const holderScript = `
	import { createServer } from "node:net";
	createServer().listen(0);
`;

const startHolder = `
	import { spawn } from "node:child_process";
	const argumentList = ${JSON.stringify(listArgument(holderScript))};
	const holder = spawn(process.execPath, argumentList, { stdio: "inherit" });
`;

test("returns the status and the output of a program that it gives input and environment", async () => {
	const long = await runProgram(process.execPath, listArgument(longScript));
	assert.deepEqual(long, {
		status: 3,
		signal: null,
		stdout: "a".repeat(300_000),
		stderr: process.env.PATH,
	});

	const echo = await runProgram(process.execPath, listArgument(echoScript), {
		cwd: import.meta.dirname,
		environment: { ONLY: "this" },
		input: "first\nsecond",
	});

	assert.equal(echo.status, 0, echo.stderr);
	assert.deepEqual(JSON.parse(echo.stdout), {
		input: "first\nsecond",
		only: "this",
		cwd: import.meta.dirname,
	});
});

test("edge: returns while a child of an ended program holds the output", async () => {
	const script = `${startHolder}
		holder.unref();
		process.stdout.write("started");
	`;

	const result = await runProgram(process.execPath, listArgument(script));

	assert.deepEqual(result, {
		status: 0,
		signal: null,
		stdout: "started",
		stderr: "",
	});
});

test("edge: returns the signal of a program that stops itself next to a child", async () => {
	const script = `${startHolder}
		process.kill(process.pid, "SIGTERM");
	`;

	const result = await runProgram(process.execPath, listArgument(script));

	assert.equal(result.status, null, result.stderr);
	assert.equal(result.signal, "SIGTERM", result.stderr);
});

test("edge: gives a program without input an input that has ended", async () => {
	const script = `
		import { text } from "node:stream/consumers";
		process.stdout.write(JSON.stringify(await text(process.stdin)));
	`;

	const result = await runProgram(process.execPath, listArgument(script));

	assert.equal(result.stdout, '""', result.stderr);
});

test("edge: returns the status of a program that does not read its input", async () => {
	const result = await runProgram(process.execPath, listArgument(""), {
		input: "a".repeat(3_000_000),
	});

	assert.equal(result.status, 0, result.stderr);
});

test("edge: rejects a program that cannot be started", async () => {
	await assert.rejects(runProgram("kanthord-absent-program", []), {
		code: "ENOENT",
	});
});

test("edge: refuses a command that is empty", async () => {
	await assert.rejects(runProgram("", []), z.ZodError);
});
