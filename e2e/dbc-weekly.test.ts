import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import {
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { test } from "node:test";

interface Run {
	status: number | null;
	output: string;
}

interface Place {
	directory: string;
	log: string;
	body: string;
}

interface FindingFile {
	name: string;
	text: string;
}

type EnvironmentParams = Record<string, string>;

const repository = resolve(import.meta.dirname, "..");
const script = join(repository, ".github", "dbc", "weekly.ts");
const fake = join(repository, "e2e", "fake", "gh.ts");
const key = "sk-ant-not-a-real-key-0123456789";
const reportEnvironment: EnvironmentParams = {
	GITHUB_REPOSITORY: "kanthorlabs/kanthord",
	GITHUB_RUN_ID: "42",
	GITHUB_SERVER_URL: "https://github.com",
	READER: "kanthorlabs",
	RESULT: "success",
};
const answer =
	"## Conclusion\n\nOne finding is new and one is fixed. Ask @octocat.\n\n## One-way decisions\n\nNone.\n";

const findingOf = (title: string, status: string): string =>
	[`# ${title}`, "", `- Status: ${status}`, "- Severity: breach", ""].join(
		"\n",
	);

const writeFinding = (place: Place, file: FindingFile): void => {
	mkdirSync(join(place.directory, ".dev", "findings"), { recursive: true });
	writeFileSync(
		join(place.directory, ".dev", "findings", file.name),
		file.text,
	);
};

const writeAnswer = (place: Place, text: string): void => {
	writeFileSync(join(place.directory, ".dev", "weekly", "answer.md"), text);
};

const weekly = (
	place: Place,
	name: string,
	params: EnvironmentParams = {},
): Promise<Run> =>
	new Promise((settle) => {
		execFile(
			"node",
			[script, name],
			{
				cwd: place.directory,
				encoding: "utf8",
				env: {
					PATH: `${join(place.directory, "bin")}${delimiter}${process.env.PATH}`,
					FAKE_GH_LOG: place.log,
					FAKE_GH_BODY: place.body,
					...params,
				},
			},
			(error, stdout, stderr) => {
				const code = error === null ? 0 : error.code;
				settle({
					status: typeof code === "number" ? code : null,
					output: `${stdout}${stderr}`,
				});
			},
		);
	});

const withPlace = async <Result>(
	use: (place: Place) => Promise<Result>,
): Promise<Result> => {
	const directory = mkdtempSync(join(tmpdir(), "kanthord-weekly-"));
	const place = {
		directory,
		log: join(directory, "gh.log"),
		body: join(directory, "body.md"),
	};
	try {
		mkdirSync(join(directory, "bin"));
		writeFileSync(
			join(directory, "bin", "gh"),
			`#!/bin/sh\nexec node "${fake}" "$@"\n`,
		);
		chmodSync(join(directory, "bin", "gh"), 0o755);
		return await use(place);
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
};

const pass = async (
	place: Place,
	name: string,
	params: EnvironmentParams = {},
): Promise<Run> => {
	const result = await weekly(place, name, params);
	assert.equal(result.status, 0, `${name}: ${result.output}`);
	return result;
};

const refuse = (result: Run, reason: RegExp): void => {
	assert.equal(result.status, 1, result.output);
	assert.match(result.output, reason);
};

const callListOf = (place: Place): string[][] =>
	readFileSync(place.log, "utf8")
		.split("\n")
		.filter((line) => line !== "")
		.map((line) => JSON.parse(line));

const createCallOf = (place: Place): string[] => {
	const call = callListOf(place).findLast(
		(argumentList) => argumentList.slice(0, 2).join(" ") === "issue create",
	);
	assert.ok(call, "gh issue create was called");
	return call;
};

const titleOf = (place: Place): string => {
	const call = createCallOf(place);
	return call[call.indexOf("--title") + 1] ?? "";
};

test("happy case: restores the last findings, counts what the run changed and opens one report issue for the reader", async () => {
	await withPlace(async (place) => {
		const state = join(place.directory, "state");
		mkdirSync(join(state, "findings"), { recursive: true });
		mkdirSync(join(state, "weekly"), { recursive: true });
		writeFileSync(
			join(state, "findings", "F01-empty-text.md"),
			findingOf("F01: An empty text has two forms", "open"),
		);
		writeFileSync(
			join(state, "findings", "F02-write-order.md"),
			findingOf("F02: No write order is valid", "open"),
		);
		writeFileSync(
			join(state, "findings", "F04-crash.md"),
			findingOf("F04: The commands crash", "open"),
		);
		writeFileSync(
			join(state, "findings", "F05-integer.md"),
			findingOf("F05: An integer column accepts 1.0", "open"),
		);
		writeFileSync(
			join(state, "findings", "F06-token.md"),
			findingOf("F06: A token in a query passes", "accepted, 2026-12-05, R39"),
		);
		writeFileSync(join(state, "findings", "README.md"), "# Findings\n");
		writeFileSync(
			join(state, "weekly", "answer.md"),
			"The report of last week.",
		);

		const restored = await pass(place, "restore", {
			GITHUB_REPOSITORY: "kanthorlabs/kanthord",
			GITHUB_REF_NAME: "main",
			FAKE_GH_RUN: '[{"databaseId":41}]',
			FAKE_GH_STATE: state,
		});
		assert.match(restored.output, /The findings of run 41 are in \.dev/);
		const listCall = callListOf(place).find(
			(argumentList) => argumentList.slice(0, 2).join(" ") === "run list",
		);
		assert.equal(listCall?.[(listCall?.indexOf("--branch") ?? 0) + 1], "main");
		await pass(place, "snapshot", { ANTHROPIC_API_KEY: key });
		assert.equal(
			existsSync(join(place.directory, ".dev", "weekly", "answer.md")),
			false,
			"the answer of last week is gone",
		);

		writeFinding(place, {
			name: "F02-write-order.md",
			text: findingOf("F02: No write order is valid", "fixed, 2026-12-12"),
		});
		writeFinding(place, {
			name: "F03-byte-order-mark.md",
			text: findingOf("F03: A byte order mark shifts every section", "open"),
		});
		writeFinding(place, {
			name: "F04-crash.md",
			text: `${findingOf("F04: The commands crash", "open")}| A new row |\n`,
		});
		writeFinding(place, {
			name: "F05-integer.md",
			text: findingOf(
				"F05: An integer column accepts 1.0",
				"accepted, 2026-12-12, R51",
			),
		});
		writeAnswer(place, answer);

		await pass(place, "guard", { ANTHROPIC_API_KEY: key });
		const counted = await pass(place, "summary");
		assert.match(
			counted.output,
			/New: 1\. Fixed: 1\. Changed: 1\. Open: 3\. Removed: 0\. Accepted: 1\./,
		);
		const reported = await pass(place, "report", {
			...reportEnvironment,
			FAKE_GH_OPEN: '[{"number":4},{"number":5}]',
		});
		assert.match(reported.output, /issues\/7/);

		const call = createCallOf(place);
		assert.match(
			titleOf(place),
			/^DbC report \d{4}-\d{2}-\d{2}: 1 new, 1 fixed, 1 changed, 3 open, 1 accepted$/,
		);
		assert.equal(call[call.indexOf("--assignee") + 1], "kanthorlabs");
		assert.equal(call[call.indexOf("--label") + 1], "dbc-report");
		assert.equal(call[call.indexOf("--repo") + 1], "kanthorlabs/kanthord");
		const body = readFileSync(place.body, "utf8");
		assert.match(body, /^@kanthorlabs: read this report, then close/);
		assert.match(
			body,
			/- Run: https:\/\/github\.com\/kanthorlabs\/kanthord\/actions\/runs\/42\n/,
		);
		assert.match(
			body,
			/- New: 1\. Fixed: 1\. Changed: 1\. Open: 3\. Accepted: 1\.\n/,
		);
		assert.match(body, /- Report issues that are still open: #4, #5\.\n/);
		assert.match(
			body,
			/\*\*New this week\*\*\n\n- F03: A byte order mark shifts every section\n/,
		);
		assert.match(
			body,
			/\*\*Fixed since the last report\*\*\n\n- F02: No write order is valid\n/,
		);
		assert.match(
			body,
			/\*\*Open, with new rows this week\*\*\n\n- F04: The commands crash\n/,
		);
		assert.match(
			body,
			/\*\*Accepted as it is: a ruling settles the finding with no fix\*\*\n\n- F05: An integer column accepts 1\.0\n/,
		);
		assert.doesNotMatch(body, /F06: A token in a query passes/);
		assert.match(body, /One finding is new and one is fixed\./);
		assert.ok(body.includes("Ask @\u200boctocat."), "the answer pings nobody");
		assert.doesNotMatch(body, /removed/i);
		assert.match(body, /gh run download 42 --repo kanthorlabs\/kanthord/);
		assert.doesNotMatch(body, /This report is the base/);
		assert.doesNotMatch(body, /The report of last week/);
	});
});

test("edge case: reports a first run with no earlier findings, a reader that cannot be assigned, an answer cut inside a code block, a run that failed and a finding file that the run removed", async () => {
	await withPlace(async (place) => {
		const restored = await pass(place, "restore", {
			GITHUB_REPOSITORY: "kanthorlabs/kanthord",
			GITHUB_REF_NAME: "main",
			FAKE_GH_RUN: '[{"databaseId":41}]',
		});
		assert.match(restored.output, /This run is the base/);
		await pass(place, "snapshot", { ANTHROPIC_API_KEY: key });
		writeFinding(place, {
			name: "F01-a.md",
			text: findingOf("F01: A", "open"),
		});
		writeFinding(place, {
			name: "F02-b.md",
			text: findingOf("F02: B", "open"),
		});
		writeAnswer(place, `\`\`\`text\n${"x".repeat(70000)}THE END`);
		await pass(place, "summary");
		await pass(place, "report", {
			...reportEnvironment,
			READER: "tuanatelsa",
			FAKE_GH_ASSIGNABLE: "no",
		});

		assert.match(titleOf(place), /: 2 new, 0 fixed, 0 changed, 2 open$/);
		assert.equal(createCallOf(place).includes("--assignee"), false);
		const body = readFileSync(place.body, "utf8");
		assert.match(body, /^@tuanatelsa: read this report/);
		assert.match(body, /This report is the base/);
		assert.doesNotMatch(body, /Report issues that are still open/);
		assert.match(body, /x\n```\n\nThe report is cut here/);
		assert.doesNotMatch(body, /THE END/);
		assert.ok(body.length < 65536, "the body fits into an issue");

		await pass(place, "report", { ...reportEnvironment, RESULT: "failure" });
		assert.match(
			titleOf(place),
			/^DbC report \d{4}-\d{2}-\d{2}: the run failed$/,
		);
		const failedBody = readFileSync(place.body, "utf8");
		assert.match(failedBody, /^@kanthorlabs: the weekly DbC run failed/);
		assert.match(failedBody, /actions\/runs\/42/);

		await pass(place, "snapshot", { ANTHROPIC_API_KEY: key });
		rmSync(join(place.directory, ".dev", "findings", "F01-a.md"));
		writeAnswer(place, answer);
		const counted = await pass(place, "summary");
		assert.match(counted.output, /Open: 1\. Removed: 1\./);
		await pass(place, "report", reportEnvironment);
		assert.match(
			titleOf(place),
			/: 0 new, 0 fixed, 0 changed, 1 open, 1 removed$/,
		);
		assert.match(
			readFileSync(place.body, "utf8"),
			/\*\*Removed without a fix: [^*]+\*\*\n\n- F01: A\n/,
		);
	});
});

test("edge case: counts a fix of an accepted finding, a finding found and accepted in one run, and keeps a settled finding with new rows out of the open ones", async () => {
	await withPlace(async (place) => {
		writeFinding(place, {
			name: "F01-a.md",
			text: findingOf("F01: A", "accepted, 2026-12-05, R39"),
		});
		writeFinding(place, {
			name: "F02-b.md",
			text: findingOf("F02: B", "fixed, 2026-12-05"),
		});
		writeFinding(place, {
			name: "F03-c.md",
			text: findingOf("F03: C", "accepted, 2026-12-05, R40"),
		});
		writeFinding(place, {
			name: "F04-d.md",
			text: findingOf("F04: D", "open"),
		});
		await pass(place, "snapshot", { ANTHROPIC_API_KEY: key });

		writeFinding(place, {
			name: "F01-a.md",
			text: findingOf("F01: A", "fixed, 2026-12-12"),
		});
		writeFinding(place, {
			name: "F02-b.md",
			text: `${findingOf("F02: B", "fixed, 2026-12-05")}| A new row |\n`,
		});
		writeFinding(place, {
			name: "F03-c.md",
			text: `${findingOf("F03: C", "accepted, 2026-12-05, R40")}| A new row |\n`,
		});
		writeFinding(place, {
			name: "F05-e.md",
			text: findingOf("F05: E", "accepted, 2026-12-12, R51"),
		});
		writeAnswer(place, answer);

		const counted = await pass(place, "summary");
		assert.match(
			counted.output,
			/New: 0\. Fixed: 1\. Changed: 0\. Open: 1\. Removed: 0\. Accepted: 1\./,
		);
		await pass(place, "report", reportEnvironment);
		assert.match(
			titleOf(place),
			/: 0 new, 1 fixed, 0 changed, 1 open, 1 accepted$/,
		);
		const body = readFileSync(place.body, "utf8");
		assert.match(body, /\*\*Fixed since the last report\*\*\n\n- F01: A\n/);
		assert.match(body, /\*\*Accepted as it is: [^*]+\*\*\n\n- F05: E\n/);
		assert.doesNotMatch(body, /New this week|Open, with new rows/);
	});
});

const restoreEnvironment: EnvironmentParams = {
	GITHUB_REPOSITORY: "kanthorlabs/kanthord",
	GITHUB_REF_NAME: "main",
	FAKE_GH_RUN: '[{"databaseId":41}]',
};

const writeSettled = (place: Place, value: unknown): void => {
	mkdirSync(join(place.directory, ".github", "dbc"), { recursive: true });
	writeFileSync(
		join(place.directory, ".github", "dbc", "settled.json"),
		typeof value === "string" ? value : JSON.stringify(value),
	);
};

const readFinding = (place: Place, name: string): string =>
	readFileSync(join(place.directory, ".dev", "findings", name), "utf8");

test("edge case: settles the findings and retires the probes that settled.json names, sets the last cell of a row with no closing bar, skips it on a first run, refuses a settled file that is invalid or names an unknown finding before it changes a file, and reports a settled finding that the run opened again", async () => {
	await withPlace(async (place) => {
		const state = join(place.directory, "state");
		mkdirSync(join(state, "findings"), { recursive: true });
		mkdirSync(join(state, "dbc", "slice-1"), { recursive: true });
		mkdirSync(join(state, "dbc", "slice-1-layout"), { recursive: true });
		writeFileSync(join(state, "dbc", "slice-1", "probe.ts"), "old");
		writeFileSync(join(state, "dbc", "slice-1-layout", "probe.ts"), "new");
		writeFileSync(
			join(state, "findings", "F01-a.md"),
			findingOf("F01: A", "open"),
		);
		writeFileSync(
			join(state, "findings", "F02-b.md"),
			findingOf("F02: B", "open"),
		);
		writeFileSync(
			join(state, "findings", "F03-c.md"),
			findingOf("F03: C", "open"),
		);
		writeFileSync(
			join(state, "findings", "README.md"),
			[
				"| # | Finding | Status |",
				"| - | ------- | ------ |",
				"| F01 | A | open |",
				"| F02 | B | open",
				"| F03 | C | open |",
				"",
			].join("\n"),
		);
		const settled = {
			findingList: [
				{
					file: "F01-a.md",
					status: "fixed",
					date: "2026-12-13",
					reason: "probe on c4fddcd",
				},
				{
					file: "F02-b.md",
					status: "accepted",
					date: "2026-12-13",
					reason: "R53",
				},
			],
			retiredProbeList: [
				{ name: "slice-1", date: "2026-12-13", reason: "old layout" },
			],
		};
		writeSettled(place, settled);

		const first = await pass(place, "restore", restoreEnvironment);
		assert.match(first.output, /This run is the base/);
		assert.doesNotMatch(first.output, /Settled/);

		const restored = await pass(place, "restore", {
			...restoreEnvironment,
			FAKE_GH_STATE: state,
		});
		assert.match(
			restored.output,
			/Settled 2 findings and retired 1 probes, as \.github\/dbc\/settled\.json says\./,
		);
		assert.match(
			readFinding(place, "F01-a.md"),
			/\n- Status: fixed, 2026-12-13, probe on c4fddcd\n/,
		);
		assert.match(
			readFinding(place, "F02-b.md"),
			/\n- Status: accepted, 2026-12-13, R53\n/,
		);
		assert.match(readFinding(place, "F03-c.md"), /\n- Status: open\n/);
		assert.equal(
			readFinding(place, "README.md"),
			[
				"| # | Finding | Status |",
				"| - | ------- | ------ |",
				"| F01 | A | fixed |",
				"| F02 | B | accepted |",
				"| F03 | C | open |",
				"",
			].join("\n"),
		);
		assert.equal(
			existsSync(join(place.directory, ".dev", "dbc", "slice-1")),
			false,
		);
		assert.equal(
			existsSync(join(place.directory, ".dev", "dbc", "slice-1-layout")),
			true,
		);

		await pass(place, "snapshot", { ANTHROPIC_API_KEY: key });
		writeAnswer(place, answer);
		const quiet = await pass(place, "summary");
		assert.match(
			quiet.output,
			/New: 0\. Fixed: 0\. Changed: 0\. Open: 1\. Removed: 0\. Accepted: 0\. Reopened: 0\./,
		);

		writeFinding(place, {
			name: "F01-a.md",
			text: `${findingOf("F01: A", "open")}| Broken again |\n`,
		});
		const counted = await pass(place, "summary");
		assert.match(counted.output, /Changed: 0\. Open: 2\. .*Reopened: 1\./);
		await pass(place, "report", reportEnvironment);
		assert.match(
			titleOf(place),
			/: 0 new, 0 fixed, 0 changed, 2 open, 1 reopened$/,
		);
		assert.match(
			readFileSync(place.body, "utf8"),
			/\*\*Reopened: [^*]+\*\*\n\n- F01: A\n/,
		);

		const refusalList = [
			{ value: "{", reason: /error\.weekly\.settled\.invalid/ },
			{
				value: {
					...settled,
					findingList: [settled.findingList[0], settled.findingList[0]],
				},
				reason:
					/error\.weekly\.settled\.invalid \{"file":"\.github\/dbc\/settled\.json","path":\["findingList"\]\}/,
			},
			{
				value: {
					...settled,
					findingList: [{ ...settled.findingList[0], status: "open" }],
				},
				reason: /error\.weekly\.settled\.invalid .*findingList\.0\.status/,
			},
			{
				value: {
					...settled,
					findingList: [{ ...settled.findingList[0], reason: "a\nb" }],
				},
				reason: /error\.weekly\.settled\.invalid .*findingList\.0\.reason/,
			},
			{
				value: {
					...settled,
					retiredProbeList: [
						{ name: "../findings", date: "2026-12-13", reason: "x" },
					],
				},
				reason: /error\.weekly\.settled\.invalid .*retiredProbeList\.0\.name/,
			},
			{
				value: {
					...settled,
					findingList: [
						settled.findingList[0],
						{ ...settled.findingList[0], file: "F09-gone.md" },
					],
				},
				reason:
					/error\.weekly\.settled\.unknown_finding \{"file":"F09-gone\.md"\}/,
			},
		];
		for (const refusal of refusalList) {
			writeSettled(place, refusal.value);
			refuse(
				await weekly(place, "restore", {
					...restoreEnvironment,
					FAKE_GH_STATE: state,
				}),
				refusal.reason,
			);
		}
		assert.match(readFinding(place, "F01-a.md"), /\n- Status: open\n/);

		writeFileSync(join(state, "findings", "F01-a.md"), "# F01: A\n");
		writeSettled(place, settled);
		refuse(
			await weekly(place, "restore", {
				...restoreEnvironment,
				FAKE_GH_STATE: state,
			}),
			/error\.weekly\.settled\.status_missing \{"file":"F01-a\.md"\}/,
		);
	});
});

test("edge case: refuses a missing key, a result that holds the key in any form or behind a link, an empty answer, a refusal of GitHub and a usage error", async () => {
	await withPlace(async (place) => {
		refuse(
			await weekly(place, "snapshot"),
			/error\.weekly\.key\.missing \{"secret":"ANTHROPIC_API_KEY"\}/,
		);

		await pass(place, "snapshot", { ANTHROPIC_API_KEY: key });
		refuse(await weekly(place, "summary"), /error\.weekly\.answer\.empty/);
		writeAnswer(place, "   \n");
		refuse(await weekly(place, "summary"), /error\.weekly\.answer\.empty/);

		writeAnswer(place, answer);
		refuse(
			await weekly(place, "report", {
				...reportEnvironment,
				FAKE_GH_REFUSED: "issue create",
			}),
			/error\.weekly\.github\.refused \{"command":"issue create"\}/,
		);
		refuse(
			await weekly(place, "report", { RESULT: "success" }),
			/error\.weekly\.environment\.missing/,
		);
		refuse(
			await weekly(place, "restore", {
				GITHUB_REPOSITORY: "kanthorlabs/kanthord",
			}),
			/error\.weekly\.environment\.missing \{"name":\["GITHUB_REF_NAME"\]\}/,
		);

		const leakList = [
			`The key is ${key}.`,
			`In base64: ${Buffer.from(key).toString("base64")}`,
			...["", "A", "AB"].map((prefix) =>
				Buffer.from(`${prefix}ANTHROPIC_API_KEY=${key}\n`).toString("base64"),
			),
			Buffer.from(`?${key}?`).toString("base64url"),
			Buffer.from(key).toString("hex").toUpperCase(),
		];
		for (const leak of leakList) {
			writeFinding(place, { name: "F01-a.md", text: leak });
			refuse(
				await weekly(place, "guard", { ANTHROPIC_API_KEY: key }),
				/error\.weekly\.key\.leaked \{"file":"\.dev\/findings\/F01-a\.md"\}/,
			);
			assert.equal(
				existsSync(join(place.directory, ".dev")),
				false,
				`nothing is left to upload after ${leak}`,
			);
		}

		writeFileSync(join(place.directory, "outside.txt"), key);
		mkdirSync(join(place.directory, ".dev", "findings"), { recursive: true });
		symlinkSync(
			join(place.directory, "outside.txt"),
			join(place.directory, ".dev", "findings", "F01-a.md"),
		);
		refuse(
			await weekly(place, "guard", { ANTHROPIC_API_KEY: key }),
			/error\.weekly\.file\.not_regular \{"file":"\.dev\/findings\/F01-a\.md"\}/,
		);
		assert.equal(
			existsSync(join(place.directory, ".dev")),
			false,
			"nothing is left to upload after a link",
		);

		const usageList = await Promise.all([
			weekly(place, ""),
			weekly(place, "publish"),
		]);
		for (const usage of usageList) {
			assert.equal(usage.status, 2, usage.output);
			assert.match(usage.output, /Usage:/);
		}
	});
});
