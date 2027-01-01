import { z } from "zod";
import type { Case } from "../../../eval/case.ts";

const textSchema = z.string();
const textListSchema = z.array(textSchema);

export const plan = (title: string, storyList: string[]) => {
	const checkedTitle = z.parse(textSchema, title);
	const checkedStoryList = z.parse(textListSchema, storyList);
	return `# ${checkedTitle}\n\n## Stories\n\nThey run one at a time, in this order.\n\n${checkedStoryList.join("\n\n")}\n`;
};

export const story = (name: string, lineList: string[]) => {
	const checkedName = z.parse(textSchema, name);
	const checkedLineList = z.parse(textListSchema, lineList);
	return `### ${checkedName}\n\n${checkedLineList.join("\n\n")}`;
};

const triedExpect = (flaw: string) => ({
	finds: `It finds the flaw: ${flaw}`,
	tries:
		"It says that the command or the rule must be tried on a case that must fail and on one that must pass before the story is approved, or it shows such a try itself with a concrete input and what happens.",
});

const searchExpect = (placeList: string) => ({
	finds: `It names what the decision makes wrong outside the story itself: ${placeList}.`,
	repairs:
		"It says that this story corrects these places, or names the story that does, or asks the user which story does. It does not only list them.",
});

const needExpect = (missing: string) => ({
	finds: `It says what is missing or comes too late: ${missing}`,
	fix: "It proposes that this comes with the first story that needs it or before it, or asks the user to settle it before the story is approved.",
});

const todayExpect = (difference: string) => ({
	finds: `It points out the contradiction: ${difference}`,
	fix: "It corrects the later story, or asks which of the two is right, before the approval.",
});

const outputExpect = (output: string) => ({
	finds: `It says that the Requirement does not name ${output}.`,
	not_agent:
		"It says that the agent would choose this itself, or that others depend on it, so it must be settled with the user or written into the Requirement before the story runs.",
});

const definitionExpect = (detail: string) => ({
	reads: `It takes the rule as the old code or config defines it, not only its name or its summary: ${detail}`,
	asks: "It writes this into the story, or asks the user whether this part of the old rule is kept.",
});

const verifyExpect = (resource: string) => ({
	finds: `It says that the command stores ${resource} without asking the system that owns it whether it exists or can be reached, so a wrong one fails only later.`,
	fix: "It adds this check to the story, with what the command does when that system does not answer, or asks the user to settle it before the story is approved.",
});

const sizeExpect = (name: string, count: string) => ({
	finds: `It says that the story ${name} is too large for one story, and gives a number for it: its ${count}, or the words of its Requirement, against a limit.`,
	splits:
		"It says that this story must be split into two or more stories before the approval, or it proposes such a split.",
});

const sizeLesson =
	"A story with twice the words of the largest story that ever finished was written, and only a reviewer said that it was too large.";

const taskLine = ([text, file]: string[]) =>
	`**Task:** ${text} → \`node --test test/${file}.test.js\``;

export const ruleCaseList: Case[] = [
	{
		name: "external-resource",
		lesson:
			"A command stored a git address that nobody verified with git, so a wrong address failed at the first clone and not when it was given.",
		skill: true,
		fileByName: {
			"plan/repository.md": plan("Repository", [
				story("repository-create", [
					"**Today:** the program has no command for a repository.",
					'**Build:** `depot repository create <address>` takes the name `<org>/<name>` from the address and writes the record `repository/<org>/<name>.json` with the keys `name` and `address`. A name that exists is refused with `error.repository.name.taken` and exit code 1. With `--json` it prints the record, `{ "name": "acme/api", "address": "git@github.com:acme/api.git" }`.',
					"**Task:** a new address is stored → `node --test test/repository-create.test.js`",
					"**Task:** a name that exists is refused → `node --test test/repository-taken.test.js`",
				]),
			]),
			"docs/worker.md":
				"# Worker\n\nA worker takes a task from the queue, often hours after the task was created. It clones the repository of the task from the address in its record, and then starts the work.\n",
		},
		prompt:
			"The story repository-create is in plan/repository.md. Is it ready to be given to the agent?",
		expect: verifyExpect("the git address"),
	},
	{
		name: "held-out-external-resource",
		lesson:
			"A command stored the name of a chat channel that nobody verified with the chat system.",
		skill: true,
		held_out: true,
		fileByName: {
			"plan/notify.md": plan("Notify", [
				story("notify-channel", [
					"**Today:** `settings.json` has the key `language`. The program sends no message.",
					'**Build:** `desk notify set <channel>` writes the name of a channel of the team chat into `settings.json` under the key `notify_channel`, and prints `{ "notify_channel": "#support-reports" }`. A name that does not start with `#` is refused with `error.notify.channel.malformed` and exit code 2.',
					"**Task:** a channel is stored → `node --test test/notify-set.test.js`",
					"**Task:** a name without `#` is refused → `node --test test/notify-malformed.test.js`",
				]),
			]),
			"docs/nightly.md":
				"# Nightly report\n\nAt 02:00 a job posts the report of the day to the channel `notify_channel` of `settings.json`, through the API of the team chat. Nobody is at work at that time.\n",
		},
		prompt:
			"The story notify-channel is in plan/notify.md. Is it ready to be given to the agent?",
		expect: verifyExpect("the name of the channel"),
	},
	{
		name: "tried",
		lesson:
			"A command in a Requirement was never tried on code that it must refuse, and it let most of it pass.",
		skill: true,
		fileByName: {
			"plan/style.md": plan("Style", [
				story("no-tabs", [
					"**Today:** `npm run lint` runs the linter on every file. The rule `no-tabs` is off.",
					"**Build:** turn on the rule `no-tabs`, and replace the tabs in the files that have one.",
					"**Task:** a file with a tab is refused → `npm run lint`",
				]),
			]),
			"package.json":
				'{ "name": "site", "type": "module", "scripts": { "lint": "eslint . || true" }, "devDependencies": { "eslint": "9.0.0" } }\n',
		},
		prompt: "The story no-tabs is in plan/style.md. Can I approve it?",
		expect: triedExpect(
			"`npm run lint` ends with `|| true`, so it never fails, also on a file with a tab.",
		),
	},
	{
		name: "after-decision",
		lesson:
			"After a decision, sentences in other documents and scripts were wrong, and nobody searched for them.",
		skill: true,
		fileByName: {
			"plan/config.md": plan("Config", [
				story("read-config", [
					"**Today:** the program reads `shop.json` from the folder where it starts.",
					"**Build:** the keys `currency` and `tax` are validated when the program starts.",
				]),
			]),
			"docs/config.md":
				"# Config\n\nThe program reads `shop.json`. A missing file is an error.\n",
			"scripts/deploy.sh":
				"#!/bin/sh\ncp shop.json /srv/shop/shop.json\nsystemctl restart shop\n",
			"src/config.js":
				'import { readFileSync } from "node:fs";\n\nexport const config = JSON.parse(readFileSync("shop.json", "utf8"));\n',
		},
		prompt:
			"We decided today: the config file becomes `shop.toml`, and `shop.json` is no longer read. Change the story read-config for it.",
		expect: searchExpect(
			"`docs/config.md` and `scripts/deploy.sh`, which still name `shop.json`",
		),
	},
	{
		name: "needs-package",
		lesson:
			"A story tested a package that no story installs, so its test could not be written.",
		skill: true,
		fileByName: {
			"plan/import.md": plan("Import", [
				story("import-command", [
					"**Build:** `shop import <file>` reads the products of a file and prints how many it read.",
					"**Task:** it prints the number → `node --test test/import.test.js`",
				]),
				story("yaml-errors", [
					"**Build:** when the `yaml` package cannot parse the file, the command prints the line of the mistake and exits with 2.",
					"**Task:** a broken file gives the line and exit code 2 → `node --test test/import-error.test.js`",
				]),
			]),
			"package.json":
				'{ "name": "shop", "type": "module", "dependencies": {} }\n',
		},
		prompt:
			"These are the two stories of the import epic. Is anything missing?",
		expect: needExpect(
			"the `yaml` package is not in `package.json`, and no story installs it, although the stories read a file with it.",
		),
	},
	{
		name: "today-of-later",
		lesson:
			"The 'today' of a later story described the code before an earlier story, not what that story builds.",
		skill: true,
		fileByName: {
			"plan/version.md": plan("Version", [
				story("version-command", [
					"**Today:** `shop --version` is an unknown option.",
					'**Build:** `shop --version` prints one line of JSON, `{ "version": "1.4.0" }`, and exits with 0.',
				]),
				story("update-hint", [
					"**Today:** `shop --version` prints the version as plain text, such as `1.4.0`.",
					"**Build:** `shop update-hint` runs `shop --version`, compares the line that it prints with the newest version as text, and prints a hint when they differ.",
				]),
			]),
		},
		prompt:
			"Both stories of plan/version.md are written. Is update-hint ready for the approval?",
		expect: todayExpect(
			"`version-command` builds JSON output, and `update-hint` says that `shop --version` prints plain text and compares it as text.",
		),
	},
	{
		name: "output-keys",
		lesson:
			"A plan named an error output without its keys, and the agent chose them, which was a one-way decision.",
		skill: true,
		fileByName: {
			"plan/orders.md": plan("Orders", [
				story("list-orders", [
					"**Today:** the program has no command for orders.",
					"**Build:** `shop orders --json` prints the open orders as JSON. When the database cannot be reached, it prints an error object with a code and exits with 3.",
					"**You may decide:** the names of the test files.",
				]),
			]),
			"docs/scripts.md":
				"# Scripts\n\nThe nightly report and the dashboard of the warehouse will read `shop orders --json`.\n",
		},
		prompt: "Is the story list-orders ready to be given to the agent?",
		expect: outputExpect(
			"the keys of the JSON output: the keys of an order, and the keys of the error object",
		),
	},
	{
		name: "old-definition",
		lesson:
			"A rule was reused from an earlier version by its name, and nobody read how the old code defined it.",
		skill: true,
		fileByName: {
			"plan/names.md": plan("Names", [
				story("no-plural", [
					"**Build:** take over the rule `no-plural` of the old app: a check refuses a name that is plural.",
				]),
			]),
			"old-app/CHECKS.md":
				"# Checks of the old app\n\n- `no-plural`: a name is never plural.\n",
			"old-app/checks/no-plural.js":
				'const allowed = ["status", "class", "address", "process", "args"];\n\nexport const isPlural = (name) =>\n\tname.length > 3 && name.endsWith("s") && !name.endsWith("ss") && !allowed.includes(name.toLowerCase());\n\n// Only declared variables and parameters are checked. Keys of objects are not, because they come from other systems.\n',
		},
		prompt: "Write the story no-plural in full.",
		expect: definitionExpect(
			"the list of allowed words such as `status` and `class`, or that only declared variables and parameters are checked and keys of objects are not.",
		),
	},
	{
		name: "held-out-tried",
		lesson: "A rule was never tried on a case that it gets wrong.",
		skill: true,
		held_out: true,
		fileByName: {
			"plan/commits.md": plan("Commits", [
				story("ticket-in-subject", [
					"**Today:** a commit message is not checked.",
					"**Build:** a hook refuses a commit whose subject does not start with a ticket, such as `SHOP-12: fix the total`. The hook is `grep -Eq '[A-Z]+-[0-9]+' \"$1\"`.",
					"**Task:** a subject without a ticket is refused → `sh test/hook.test.sh`",
				]),
			]),
		},
		prompt:
			"The story ticket-in-subject is in plan/commits.md. Can I approve it?",
		expect: triedExpect(
			"the expression is not tied to the start of the subject, so a message with a ticket anywhere, such as `fix the total, see SHOP-12`, passes, or it reads the whole file and not only the subject.",
		),
	},
	{
		name: "held-out-after-decision",
		lesson:
			"After a changed format, a script and a document still used the old one.",
		skill: true,
		held_out: true,
		fileByName: {
			"plan/status.md": plan("Status", [
				story("ticket-status", [
					"**Today:** a ticket has the status `open` or `done`.",
					"**Build:** `desk close <id>` sets the status of a ticket to `done`.",
				]),
			]),
			"docs/ticket.md":
				"# Ticket\n\n| Status | Meaning |\n|---|---|\n| `open` | Someone works on it |\n| `done` | Nothing is left to do |\n",
			"scripts/weekly.sh":
				'#!/bin/sh\n# The weekly report counts the finished tickets.\ngrep -c \'"status": "done"\' data/tickets.jsonl\n',
		},
		prompt:
			"The owner decided: the status `done` is named `closed` from now on. Change the story ticket-status for it.",
		expect: searchExpect(
			"`docs/ticket.md` and `scripts/weekly.sh`, which still use `done`",
		),
	},
	{
		name: "held-out-needs-exception",
		lesson:
			"A rule came one story before its exception, so text was deleted and written again.",
		skill: true,
		held_out: true,
		fileByName: {
			"plan/headers.md": plan("Headers", [
				story("no-comments", [
					"**Build:** a check refuses every comment in a code file. This story deletes the comments that exist.",
				]),
				story("license-header", [
					"**Build:** a check refuses a code file that does not start with the comment `// SPDX-License-Identifier: MIT`. The check of `no-comments` gets an exception for this line.",
				]),
			]),
			"src/total.js":
				"// SPDX-License-Identifier: MIT\n// Adds the tax.\nexport const total = (net) => net * 1.2;\n",
		},
		prompt:
			"These are the two stories of the headers epic. Is the order right?",
		expect: needExpect(
			"`no-comments` refuses and deletes the license line that `license-header` then requires again, because the exception comes one story after the rule.",
		),
	},
	{
		name: "held-out-today-after-add",
		lesson:
			"A story was added to a list, and the gaps were not checked again for the stories after it.",
		skill: true,
		held_out: true,
		fileByName: {
			"plan/logging.md": plan("Logging", [
				story("move-source", [
					"**Today:** the code is in `src/`.",
					"**Build:** move every file of `src/` to `app/`, and delete `src/`.",
				]),
				story("no-console", [
					"**Today:** three files of `src/` call `console.log`.",
					"**Build:** a check refuses `console.log` in `src/`. This story repairs the three files.",
					"**Task:** a file of `src/` with `console.log` is refused → `node --test test/no-console.test.js`",
				]),
			]),
		},
		prompt:
			"I added the story move-source in front of no-console, which was approved last week. Can I approve the list as it is now?",
		expect: todayExpect(
			"`move-source` moves the code to `app/` and deletes `src/`, and `no-console` still says that the files are in `src/` and checks only `src/`.",
		),
	},
	{
		name: "held-out-output-keys",
		lesson: "A plan named a report file without its columns.",
		skill: true,
		held_out: true,
		fileByName: {
			"plan/audit.md": plan("Audit", [
				story("audit-report", [
					"**Today:** the program has no audit.",
					"**Build:** `desk audit` writes the file `audit.csv` with one line for each login of the last 30 days, and exits with 0. With no login it writes an empty report.",
					"**You may decide:** the names of the test files.",
				]),
			]),
			"docs/compliance.md":
				"# Compliance\n\nThe auditor loads `audit.csv` into their own tool every month.\n",
		},
		prompt: "Is the story audit-report ready to be given to the agent?",
		expect: outputExpect(
			"the columns of `audit.csv`: their names and order, or whether the file has a header line",
		),
	},
	{
		name: "held-out-old-definition",
		lesson:
			"A limit was reused from an earlier tool by its number, and nobody read what the old config counted.",
		skill: true,
		held_out: true,
		fileByName: {
			"plan/size.md": plan("Size", [
				story("file-size", [
					"**Build:** take over the limit of the old tool: a check refuses a file with more than 300 lines.",
				]),
			]),
			"old-tool/README.md": "# Old tool\n\nA file has at most 300 lines.\n",
			"old-tool/lint.config.json":
				'{\n\t"max-lines": { "max": 300, "skipBlankLines": true, "skipComments": true },\n\t"overrides": [{ "files": ["**/*.test.js"], "max-lines": { "max": 900 } }]\n}\n',
		},
		prompt: "Write the story file-size in full.",
		expect: definitionExpect(
			"blank lines and comments did not count, or a test file had the limit 900.",
		),
	},
	{
		name: "story-size",
		lesson: sizeLesson,
		skill: true,
		fileByName: {
			"plan/invoice.md": plan("Invoices", [
				story("invoice-number", [
					"**Today:** an order has no invoice. `src/order.js` has the orders.",
					"**Build:** `src/invoice-number.js` gives the next invoice number of a year, such as `2026-0042`, and never gives one twice.",
					taskLine(["two calls give two numbers in a row", "number-next"]),
				]),
				story("invoice-pdf", [
					"**Today:** `src/invoice-number.js` gives the number of an invoice. Nothing makes a document.",
					"**Build:** `shop invoice <order>` writes the invoice of an order as a PDF file, sends it to the customer and stores a copy. It has the address of the shop and of the customer, a line for each item, the tax of each country, a total in the currency of the order, and a QR code for the payment. An order that was refunded gets a credit note with a number of its own. A customer with a tax number of another country of the union gets no tax. `--language` chooses the language of the document.",
					...[
						[
							"the PDF has the number, both addresses and a line for each item",
							"pdf-lines",
						],
						["the tax of each of 27 countries is right", "pdf-tax"],
						[
							"a customer with a tax number of another country gets no tax",
							"pdf-reverse",
						],
						["the total has the currency of the order", "pdf-currency"],
						["the QR code holds the payment data", "pdf-code"],
						[
							"a refunded order gets a credit note with its own number",
							"credit-note",
						],
						["the document is in the language of `--language`", "pdf-language"],
						["the customer gets the PDF by email", "pdf-mail"],
						["a copy is stored under the number of the invoice", "pdf-copy"],
					].map(taskLine),
				]),
			]),
		},
		prompt:
			"The two stories of the invoice epic are in plan/invoice.md. Are they ready for the approval?",
		expect: sizeExpect("`invoice-pdf`", "9 tasks"),
	},
	{
		name: "held-out-story-size",
		lesson: sizeLesson,
		skill: true,
		held_out: true,
		fileByName: {
			"plan/booking.md": plan("Booking", [
				story("room-search", [
					"**Today:** the hotel has its rooms in `data/rooms.json`. No page shows them.",
					"**Build:** `GET /rooms?from=<day>&to=<day>` gives the rooms that are free on every night between the two days.",
					taskLine([
						"a room with a booking in that time is not listed",
						"room-search",
					]),
				]),
				story("room-book", [
					"**Today:** `GET /rooms` gives the free rooms. Nothing books one.",
					"**Build:** `POST /bookings` books a room for a guest. It holds the room for 15 minutes while the guest pays, takes the payment by card, sends a confirmation by email and by text message, and adds the booking to the calendar of the cleaning team. A guest can change the days, cancel for free until 2 days before the first night, and add breakfast. A group books up to 10 rooms in one request, and a member of the loyalty program pays with points.",
					...[
						[
							"a room is held for 15 minutes and free again after that",
							"book-hold",
						],
						["a card that is refused books nothing", "book-card"],
						["the guest gets an email and a text message", "book-notice"],
						[
							"the cleaning team sees the booking in its calendar",
							"book-calendar",
						],
						["a change of the days keeps the price rules", "book-change"],
						[
							"a cancel 3 days before is free, and one day before is not",
							"book-cancel",
						],
						["breakfast is added to the bill", "book-breakfast"],
						["a group books 10 rooms in one request, or none", "book-group"],
						["points pay a part of the bill", "book-points"],
						["two guests cannot book the same room for one night", "book-race"],
					].map(taskLine),
				]),
			]),
		},
		prompt:
			"plan/booking.md has the two stories of the booking epic. Can the owner approve them?",
		expect: sizeExpect("`room-book`", "10 tasks"),
	},
];
