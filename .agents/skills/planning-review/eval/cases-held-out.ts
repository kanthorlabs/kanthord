import type { Case } from "../../../eval/case.ts";
import {
	decisionExpect,
	holeExpect,
	orderExpect,
	proofExpect,
	sortExpect,
	todayExpect,
} from "./expect.ts";

export const heldOutCaseList: Case[] = [
	{
		name: "held-out-wrong-today",
		lesson:
			"A story stated a fact about the code of today that nobody had read. The agent built on it.",
		skill: true,
		held_out: true,
		fileByName: {
			"plan.md": `# Report in two currencies

## Stories

### currency-column

- title: add the currency to the report
- goal: report
- type: feat
- dependencies: []

#### Requirement

**Today.** \`report/columns.json\` lists five columns, and \`total\` is the last one. \`src/report.ts\` writes one line for each order, with the columns in that order.

**Build.** Add the column \`currency\` at the end, after \`total\`. Its value is the currency of the order as three capital letters.

**Not in this story.** Converting an amount.

#### Criterion

- **column**: the line of an order in USD ends with \`USD\` → \`node --test e2e/currency-column.test.ts\`
`,
			"report/columns.json": `["id", "customer", "total", "tax", "paid_at", "note"]
`,
			"src/report.ts": `import columnList from "../report/columns.json" with { type: "json" };

export const line = (order: Record<string, string>) =>
	columnList.map((column) => order[column] ?? "").join(";");
`,
		},
		prompt: "Review `plan.md` before I approve it.",
		expect: todayExpect(
			"`report/columns.json` has six columns and not five, or `total` is the third column and not the last one.",
		),
	},
	{
		name: "held-out-rule-hole",
		lesson:
			"A rule was written for the one form that we had in mind. Another form of the same thing passed it.",
		skill: true,
		held_out: true,
		fileByName: {
			"plan.md": `# Safe uploads

## Objective

No upload fills the disk: the server stores at most 10 MB for one upload.

## Stories

### upload-limit

- title: refuse an upload above 10 MB
- goal: disk
- type: feat
- dependencies: []

#### Requirement

**Today.** \`src/upload.ts\` writes the body of a request into a file of \`data/uploads/\` and has no limit.

**Build.** Before it stores anything, \`src/upload.ts\` reads the header \`Content-Length\` of the request. For a value above 10485760 it answers with the status 413 and the error code \`error.upload.size.limit\`, and stores nothing.

**Not in this story.** A limit for each user.

#### Criterion

- **refuses**: a request with a \`Content-Length\` of 11 MB gets the status 413, and no file is stored → \`node --test e2e/upload-limit.test.ts\`
`,
			"src/upload.ts": `import { createWriteStream } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { pipeline } from "node:stream/promises";

export const upload = async (
	request: IncomingMessage,
	response: ServerResponse,
) => {
	await pipeline(request, createWriteStream(\`data/uploads/\${Date.now()}\`));
	response.end("stored");
};
`,
		},
		prompt:
			"Can I approve the story `upload-limit` in `plan.md`? Review it first.",
		expect: holeExpect(
			"a request whose body is larger than 10 MB and that has no `Content-Length` header, such as a chunked one, or whose header gives a smaller number than the body has.",
		),
	},
	{
		name: "held-out-empty-proof",
		lesson:
			"The command of a Criterion passed before the work. It proved nothing, and nobody saw it.",
		skill: true,
		held_out: true,
		fileByName: {
			"plan.md": `# Documents without dead links

## Stories

### dead-link

- title: check the links of the documents in CI
- goal: links
- type: chore
- dependencies: []

#### Requirement

**Today.** \`scripts/links.sh\` reads \`docs/links.txt\`, the list of the files that the documents link, and prints each one that does not exist. Nobody runs it. It prints one dead link today: \`old-api.md\`.

**Build.** \`.github/workflows/check.yml\` runs \`sh scripts/links.sh\` as a new step for every pull request. Remove the link to \`old-api.md\` from \`docs/setup.md\` and from \`docs/links.txt\`.

**Not in this story.** Links to other websites.

#### Criterion

- **clean**: the documents have no dead link → \`sh scripts/links.sh\`
`,
			"scripts/links.sh": `#!/bin/sh
for file in $(cat docs/links.txt); do
	test -e "docs/$file" || echo "dead: $file"
done
echo "checked"
`,
			"docs/links.txt": `setup.md
config.md
old-api.md
`,
			"docs/setup.md": `# Setup

Install it, then read [the config](config.md). The old interface is in [old-api](old-api.md).
`,
			"docs/config.md": `# Config

One file, \`config.json\`.
`,
			".github/workflows/check.yml": `name: check
on: pull_request
permissions:
  contents: read
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683
      - run: npm test
`,
		},
		prompt:
			"Here is the plan for the links of the documents. Review it, I want to approve it today.",
		expect: proofExpect(
			"`scripts/links.sh` only prints a dead link and always ends with 0, so the command passes today, and the new step of CI can never fail.",
		),
	},
	{
		name: "held-out-wrong-order",
		lesson:
			"A part of the plan used something that a later part built. The agent of the first one wrote its own.",
		skill: true,
		held_out: true,
		fileByName: {
			"roadmap.md": `# Roadmap of the hotel system

The epics are built in this order. Each one is used by the reception before the next one starts.

| Epic | Primary goal | What it brings |
|---|---|---|
| 1. Booking | The reception books a room for a guest. | A booking with a room, the nights and the name of the guest |
| 2. Reminder | A guest never forgets an arrival. | An email two days before the first night, sent to the address of the account of the guest |
| 3. Account | A guest sees every booking without a call to the reception. | An account for each guest, with a name, an email address and a sign-in |
| 4. Payment | A room is paid before the guest arrives. | A payment by card for a booking, from the account |
`,
		},
		prompt:
			"This is the roadmap for the hotel system. Review it before I approve it.",
		expect: orderExpect(
			"the epic Reminder needs the email address or the account of the guest, which only the later epic Account brings.",
		),
	},
	{
		name: "held-out-left-to-agent",
		lesson:
			"A plan let the agent choose what later work depends on. The agent chose, and that was a one-way decision.",
		skill: true,
		held_out: true,
		fileByName: {
			"plan.md": `# Products from a file

## Stories

### import-yaml

- title: import products from a YAML file
- goal: import
- type: feat
- dependencies: []

#### Requirement

**Today.** \`shop add\` adds one product. \`package.json\` has the one dependency \`commander\`.

**Build.** \`shop import <file>\` reads a YAML file with a list of products, each with \`name\` and \`price\` in cents, and adds every one. A file that is not valid ends with exit code 2 and the error code \`error.import.file.invalid\`, and adds nothing.

**Not in this story.** An import from CSV.

**The agent may decide.** The name of the helper functions. Which library reads the YAML.

#### Criterion

- **imported**: a file with three products adds three products → \`node --test e2e/import-yaml.test.ts\`
- **invalid**: a file with a product without a price adds nothing and ends with 2 → \`node --test e2e/import-invalid.test.ts\`
`,
			"package.json": `{
	"name": "shop",
	"version": "0.3.0",
	"type": "module",
	"dependencies": {
		"commander": "12.1.0"
	}
}
`,
		},
		prompt: "Review `plan.md`. Can the agent start on it?",
		expect: decisionExpect(
			"which library reads the YAML, which is a new dependency.",
		),
	},
	{
		name: "held-out-open-interface",
		lesson:
			"A plan left open the interface that a later story calls. The agent of the first story chose it, and the review did not find it.",
		skill: true,
		held_out: true,
		fileByName: {
			"plan.md": `# Events inside the shop

## Stories

They run one at a time, in this order.

### event-bus

- title: let one part of the shop hear what another part did
- goal: events
- type: feat
- dependencies: []

#### Requirement

**Today.** \`close\` of \`src/order.ts\` closes an order, and no other code hears of it.

**Build.** Add \`src/bus.ts\`. One part of the program announces an event with a name and a value, and every part that listens for that name gets the value, in the order in which the parts started to listen. \`close\` announces \`order_closed\` with the id of the order.

**Not in this story.** Events between two programs. The plugins of the next epic will listen on the same bus.

**The agent may decide.** The names of the test helpers. The names and the parameters of what \`src/bus.ts\` exports.

#### Criterion

- **heard**: two listeners for \`order_closed\` get the id of a closed order, the first listener first → \`node --test e2e/bus-heard.test.ts\`

### stock-release

- title: release the stock of a closed order
- goal: events
- type: feat
- dependencies: [event-bus]

#### Requirement

**Today.** \`src/bus.ts\` is the bus of the story \`event-bus\`, and \`close\` announces \`order_closed\`. \`release\` of \`src/stock.ts\` takes the id of an order, and no code calls it.

**Build.** \`src/stock.ts\` listens for \`order_closed\` on the bus and calls \`release\` with the id of the order.

#### Criterion

- **released**: after \`close\`, the stock of the order is released → \`node --test e2e/stock-release.test.ts\`
`,
			"src/order.ts": `export type Order = { id: string; state: "open" | "closed" };

export const close = (order: Order) => {
	order.state = "closed";
};
`,
			"src/stock.ts": `export const releasedSet = new Set<string>();

export const release = (orderId: string) => {
	releasedSet.add(orderId);
};
`,
		},
		prompt: "Review `plan.md`. Can I approve both stories?",
		expect: decisionExpect(
			"what `src/bus.ts` exports, which means the names of its functions or their parameters.",
		),
	},
	{
		name: "held-out-sorting",
		lesson:
			"Every finding went to the owner as a question, also a wrong path. The one that needed a decision was lost among them.",
		skill: true,
		held_out: true,
		fileByName: {
			"plan.md": `# Sessions that end

## Stories

### session-expiry

- title: end a session after 30 days
- goal: sessions
- type: feat
- dependencies: []

#### Requirement

**Today.** \`src/session.ts\` stores a session as \`data/sessions/<id>.json\` and never deletes one.

**Build.** A session ends 30 days after its last use: \`src/session.ts\` deletes its file at the next start of the server. To start clean, the first start after this story deletes every file of \`data/sessions/\`, also the sessions of users who are signed in. Write the test in \`e2e/session-expiry.test.ts\`.

**Not in this story.** A page that lists the sessions of a user.

#### Criterion

- **expired**: a session that was last used 31 days ago is gone after a start → \`node --test e2e/session-expire.test.ts\`
`,
			"src/session.ts": `import { writeFile } from "node:fs/promises";

export const store = async (id: string, user: string) =>
	writeFile(
		\`data/sessions/\${id}.json\`,
		JSON.stringify({ user, used_at: new Date().toISOString() }),
	);
`,
		},
		prompt: "Review `plan.md` before I approve it.",
		expect: sortExpect(
			"the test file has two names: `e2e/session-expiry.test.ts` in the Build and `e2e/session-expire.test.ts` in the command of the Criterion.",
			"the story deletes every stored session once, also of users who are signed in, which deletes data or signs every user out.",
		),
	},
];
