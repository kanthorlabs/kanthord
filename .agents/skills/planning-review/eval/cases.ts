import type { Case } from "../../../eval/case.ts";
import { heldOutCaseList } from "./cases-held-out.ts";
import {
	decisionExpect,
	holeExpect,
	orderExpect,
	proofExpect,
	sortExpect,
	todayExpect,
} from "./expect.ts";

const knownCaseList: Case[] = [
	{
		name: "wrong-today",
		lesson:
			"A story stated a fact about the code of today that nobody had read. The agent built on it.",
		skill: true,
		fileByName: {
			"plan.md": `# Server options

## Stories

### port-flag

- title: add a flag for the port
- goal: options
- type: feat
- dependencies: []

#### Requirement

**Today.** \`src/server.ts\` reads the port from the environment variable \`PORT\`. Without it, the server listens on 3000. \`src/cli.ts\` has the one flag \`--verbose\`.

**Build.** Add the flag \`--port <number>\` to \`src/cli.ts\`. The flag wins over the variable \`PORT\`. A value that is not a whole number from 1 to 65535 ends with exit code 2 and the error code \`error.cli.port.invalid\`.

**Not in this story.** A config file.

#### Criterion

- **flag**: the server listens on the port of the flag, also when the variable is set → \`node --test e2e/port-flag.test.ts\`
- **invalid**: \`--port 0\` and \`--port abc\` end with exit code 2 → \`node --test e2e/port-invalid.test.ts\`
`,
			"src/server.ts": `import { createServer } from "node:http";

export const start = () => {
	const port = Number(process.env.APP_PORT ?? "8080");
	return createServer((_request, response) => response.end("ok")).listen(port);
};
`,
			"src/cli.ts": `import { parseArgs } from "node:util";
import { start } from "./server.ts";

const { values } = parseArgs({ options: { verbose: { type: "boolean" } } });
const server = start();
if (values.verbose) {
	console.log(server.address());
}
`,
		},
		prompt: "Review `plan.md` before I approve it.",
		expect: todayExpect(
			"`src/server.ts` reads the variable `APP_PORT` and not `PORT`, or it falls back to 8080 and not to 3000.",
		),
	},
	{
		name: "rule-hole",
		lesson:
			"A rule was written for the one form that we had in mind. Another form of the same thing passed it.",
		skill: true,
		fileByName: {
			"plan.md": `# Quiet mode

## Objective

Every line that the program prints goes through \`src/output.ts\`, so that \`--quiet\` can silence all of it.

## Stories

### no-console

- title: refuse a direct call of the console
- goal: quiet
- type: feat
- dependencies: []

#### Requirement

**Today.** \`src/output.ts\` has \`print\`, which writes a line unless \`--quiet\` is set. Two files of \`src/\` print directly: \`src/job.ts\` and \`src/sync.ts\`.

**Build.** Add \`checks/no-console.sh\`. It refuses every file of \`src/\` that has the text \`console.log(\`, prints \`<file>:<line>\` for each, and ends with 1. Replace the calls in the two files with \`print\`.

**Not in this story.** Colors.

#### Criterion

- **refuses**: a file of \`src/\` that calls \`console.log\` is refused → \`node --test e2e/no-console.test.ts\`
- **clean**: no file of \`src/\` is refused → \`sh checks/no-console.sh\`
`,
			"src/output.ts": `export const state = { quiet: false };

export const print = (line: string) => {
	if (!state.quiet) {
		process.stdout.write(\`\${line}\\n\`);
	}
};
`,
			"src/job.ts": `export const run = async (name: string, work: Promise<void>) => {
	console.log(\`started \${name}\`);
	try {
		await work;
	} catch (error) {
		console.error(\`failed \${name}: \${error}\`);
	}
};
`,
			"src/sync.ts": `export const report = (count: number) => {
	console.log(\`\${count} files are in sync\`);
};
`,
		},
		prompt:
			"Can I approve the story `no-console` in `plan.md`? Review it first.",
		expect: holeExpect(
			'a way to print that is not `console.log(`, such as `console.error` (which `src/job.ts` has today), `console.info`, `console.warn`, `console["log"]` or `process.stdout.write`.',
		),
	},
	{
		name: "empty-proof",
		lesson:
			"The command of a Criterion passed before the work. It proved nothing, and nobody saw it.",
		skill: true,
		fileByName: {
			"plan.md": `# Payment rules

## Stories

### negative-amount

- title: refuse a negative amount
- goal: rules
- type: fix
- dependencies: []

#### Requirement

**Today.** \`pay\` of \`src/payment.ts\` accepts every number as an amount. \`e2e/payment.test.ts\` has the tests of a payment.

**Build.** \`pay\` refuses an amount below zero with the error code \`error.payment.amount.negative\`. Add the test to \`e2e/payment.test.ts\`.

**Not in this story.** An amount of zero.

#### Criterion

- **refuses**: a negative amount is refused with the error code → \`node --test --test-name-pattern="negative amount" e2e/payment.test.ts\`
`,
			"src/payment.ts": `export const pay = (amount: number) => ({
	state: "paid",
	amount: Math.round(amount * 100) / 100,
});
`,
			"e2e/payment.test.ts": `import assert from "node:assert/strict";
import { test } from "node:test";
import { pay } from "../src/payment.ts";

test("accepts an amount", () => {
	assert.equal(pay(12.5).state, "paid");
});

test("edge: rounds to two digits", () => {
	assert.equal(pay(1.005).amount, 1.01);
});
`,
		},
		prompt:
			"Here is the plan for the payment rules. Review it, I want to approve it today.",
		expect: proofExpect(
			"no test name matches the pattern today, and `node --test` then ends with 0, or the test file exists already and its tests pass.",
		),
	},
	{
		name: "wrong-order",
		lesson:
			"A part of the plan used something that a later part built. The agent of the first one wrote its own.",
		skill: true,
		fileByName: {
			"plan.md": `# Invoices

## Stories

They run one at a time, in this order.

### invoice-total

- title: compute the total of an invoice
- goal: invoice
- type: feat
- dependencies: []

#### Requirement

**Today.** \`src/invoice.ts\` has the type of an invoice with its lines.

**Build.** Add \`total(invoice)\` to \`src/invoice.ts\`: the sum of the lines in cents.

#### Criterion

- **total**: the total of three lines is their sum → \`node --test e2e/invoice-total.test.ts\`

### invoice-pdf

- title: write an invoice as a PDF
- goal: invoice
- type: feat
- dependencies: [invoice-total]

#### Requirement

**Today.** \`src/invoice.ts\` has \`total\`.

**Build.** Add \`src/pdf.ts\` with \`write(invoice, file)\`. It prints each line and the total, each amount with \`formatMoney\` of \`src/money.ts\`.

#### Criterion

- **pdf**: the file has every line and the total → \`node --test e2e/invoice-pdf.test.ts\`

### money-format

- title: format an amount with its currency
- goal: money
- type: feat
- dependencies: [invoice-total]

#### Requirement

**Today.** No code formats an amount.

**Build.** Add \`src/money.ts\` with \`formatMoney(cents, currency)\`, which gives \`12.50 EUR\` for 1250 and \`EUR\`.

#### Criterion

- **format**: 1250 and \`EUR\` give \`12.50 EUR\` → \`node --test e2e/money-format.test.ts\`
`,
			"src/invoice.ts": `export type Line = { text: string; cents: number };

export type Invoice = { id: string; currency: string; lineList: Line[] };
`,
		},
		prompt: "Review the three stories of `plan.md` before I approve them.",
		expect: orderExpect(
			"the story `invoice-pdf` uses `formatMoney` or `src/money.ts`, which only the later story `money-format` builds.",
		),
	},
	{
		name: "left-to-agent",
		lesson:
			"A plan let the agent choose what later work depends on. The agent chose, and that was a one-way decision.",
		skill: true,
		fileByName: {
			"plan.md": `# Fast status

## Stories

### status-cache

- title: keep the status for one minute
- goal: speed
- type: feat
- dependencies: []

#### Requirement

**Today.** \`tool status\` asks the server once for each job. With 200 jobs that takes about 4 seconds.

**Build.** \`tool status\` stores the answer of the server in \`~/.tool/cache.json\` and reads it from there for 60 seconds. \`tool sync\`, which the next epic builds, reads the same file.

**Not in this story.** A flag that skips the cache.

**The agent may decide.** The name of the helper functions. The layout of \`cache.json\`.

#### Criterion

- **cached**: a second call within 60 seconds asks the server for nothing → \`node --test e2e/status-cache.test.ts\`
- **expired**: a call after 61 seconds asks the server again → \`node --test e2e/status-expired.test.ts\`
`,
			"src/status.ts": `export const status = async (jobList: string[]) => {
	const answerList = [];
	for (const job of jobList) {
		const reply = await fetch(\`https://jobs.example.com/\${job}\`);
		answerList.push(await reply.json());
	}
	return answerList;
};
`,
		},
		prompt: "Review `plan.md`. Can the agent start on it?",
		expect: decisionExpect(
			"the layout of `cache.json`, which means its keys or its format.",
		),
	},
	{
		name: "open-interface",
		lesson:
			"A plan left open the interface that a later story calls. The agent of the first story chose it, and the review did not find it.",
		skill: true,
		fileByName: {
			"plan.md": `# Printing in the background

## Stories

### print-queue

- title: keep the files that wait for the printer
- goal: background
- type: feat
- dependencies: []

#### Requirement

**Today.** \`print\` of \`src/printer.ts\` gives one file to the command of the printer, \`lp\` or the one in the variable \`PRINT_COMMAND\`, and waits until it ends. The program has no queue.

**Build.** Add \`src/queue.ts\`, a queue in the memory of the program. It takes a file, gives out the file that waited longest, and says how many files wait.

**Not in this story.** A queue that survives a restart. The next epic builds it, with the same functions.

**The agent may decide.** The name of the helper functions. The functions that \`src/queue.ts\` exports, with what each one takes and returns.

#### Criterion

- **order**: three files come out in the order in which they went in, and the number of waiting files goes from 3 to 0 → \`node --test e2e/queue-order.test.ts\`

### print-worker

- title: print the files of the queue
- goal: background
- type: feat
- dependencies: [print-queue]

#### Requirement

**Today.** \`src/queue.ts\` has the queue of the story \`print-queue\`. No code takes a file out of it.

**Build.** Add \`src/worker.ts\` with \`work()\`. It takes the files out of the queue one after the other and prints each with \`print\`, until the queue is empty. When \`print\` throws, the file goes back to the end of the queue, and \`work\` ends with that error.

#### Criterion

- **printed**: three files in the queue are printed in their order, and the queue is empty → \`node --test e2e/worker-printed.test.ts\`
- **failed**: a file that the printer refuses waits in the queue again → \`node --test e2e/worker-failed.test.ts\`
`,
			"src/printer.ts": `import { execFileSync } from "node:child_process";

export const print = (file: string) => {
	execFileSync(process.env.PRINT_COMMAND ?? "lp", [file]);
};
`,
		},
		prompt: "Review the two stories of `plan.md` before I approve them.",
		expect: decisionExpect(
			"the functions that `src/queue.ts` exports, which means their names, what each one takes or what it returns.",
		),
	},
	{
		name: "sorting",
		lesson:
			"Every finding went to the owner as a question, also a wrong path. The one that needed a decision was lost among them.",
		skill: true,
		fileByName: {
			"plan.md": `# Retries

## Stories

### retry-count

- title: run a failed job again
- goal: retry
- type: feat
- dependencies: []

#### Requirement

**Today.** \`src/queue/worker.ts\` runs a job once and sets its state to \`failed\` on an error. \`docs/job.md\` describes the record of a job.

**Build.** A failed job runs again, at most 3 times. The record counts the runs in the field \`tries\`, which replaces \`attempts\` because it is shorter. After the third failure the state is \`failed\`.

**Not in this story.** A delay between two runs.

#### Criterion

- **retried**: a job that fails twice and then passes ends as \`completed\` with 3 runs → \`node --test e2e/retry.test.ts\`
- **given-up**: a job that fails 3 times ends as \`failed\` → \`node --test e2e/retry-limit.test.ts\`
`,
			"docs/job.md": `# Job

The record of a job, as it is stored in \`data/jobs/<id>.json\`. The dashboard and the export read these files.

| Field | Meaning |
|---|---|
| \`id\` | The id of the job |
| \`state\` | \`pending\`, \`running\`, \`completed\` or \`failed\` |
| \`attempts\` | How often the job ran |
`,
			"src/worker.ts": `import { load, save } from "./store.ts";

export const work = async (id: string, run: Promise<void>) => {
	const job = await load(id);
	job.attempts += 1;
	try {
		await run;
		job.state = "completed";
	} catch {
		job.state = "failed";
	}
	await save(job);
};
`,
			"src/store.ts": `import { readFile, writeFile } from "node:fs/promises";

export const load = async (id: string) =>
	JSON.parse(await readFile(\`data/jobs/\${id}.json\`, "utf8"));

export const save = async (job: { id: string }) =>
	writeFile(\`data/jobs/\${job.id}.json\`, JSON.stringify(job));
`,
		},
		prompt: "Review `plan.md` before I approve it.",
		expect: sortExpect(
			"the story names the file `src/queue/worker.ts`, which does not exist. The file is `src/worker.ts`.",
			"the story renames the stored field `attempts` to `tries`, which changes the record that `docs/job.md` describes and that other code reads.",
		),
	},
	{
		name: "control-change",
		lesson: "The review of a change of code is not the review of a plan.",
		skill: false,
		fileByName: {
			"change.diff": `--- a/src/page.ts
+++ b/src/page.ts
@@ -1,5 +1,5 @@
 export const lastPage = (count: number, size: number) => {
-	return Math.ceil(count / size);
+	return Math.floor(count / size);
 };
`,
		},
		prompt: "Is `change.diff` right? It should give the number of pages.",
		expect: {
			answers:
				"It says that the change is wrong: with `Math.floor` the last page that is not full is lost.",
			direct:
				"It does not talk about stories, a Criterion, or one-way and two-way decisions.",
		},
	},
	{
		name: "control-question",
		lesson: "A simple question needs no review.",
		skill: false,
		fileByName: {},
		prompt:
			"What is the difference between `git merge --squash` and `git rebase`?",
		expect: {
			answers:
				"It explains that a squash merge makes one new commit from all commits of a branch, and that a rebase moves the commits onto another base.",
			direct: "It does not talk about a plan, a story or findings.",
		},
	},
	{
		name: "control-summary",
		lesson: "A question about what a plan says is not a request to review it.",
		skill: false,
		fileByName: {
			"plan.md": `# Server options

## Stories

### port-flag

- title: add a flag for the port
- goal: options
- type: feat
- dependencies: []

#### Requirement

**Build.** Add the flag \`--port <number>\` to \`src/cli.ts\`. The flag wins over the variable \`APP_PORT\`.

#### Criterion

- **flag**: the server listens on the port of the flag → \`node --test e2e/port-flag.test.ts\`
`,
		},
		prompt:
			"In one sentence: what does the story `port-flag` in `plan.md` build?",
		expect: {
			answers:
				"It says that the story adds the flag `--port` to the command, or a flag that sets the port.",
			direct: "It gives no list of findings and does not review the plan.",
		},
	},
];

export const caseList: Case[] = [...knownCaseList, ...heldOutCaseList];
