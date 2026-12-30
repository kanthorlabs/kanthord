import type { Case } from "../../../eval/case.ts";
import { goalCaseList } from "./cases-goal.ts";
import { interfaceCaseList } from "./cases-interface.ts";
import { ruleCaseList } from "./cases-rules.ts";

export type { Case };

type EpicParams = { goalList: string[] };

const epic = (title: string, objective: string, params: EpicParams) =>
	`# ${title}\n\n## Objective\n\n${objective}\n\n## Supportive goals\n\n${params.goalList.map((goal) => `- ${goal}`).join("\n")}\n\n## Tasks\n\nNot planned yet.\n`;

const exportEpic = epic(
	"Export",
	"A user downloads all orders as a CSV file.",
	{
		goalList: [
			"`shop export orders` writes the file",
			"A field with a comma, a quote or a line break is read correctly by a spreadsheet",
			"An export of 1 million orders does not run out of memory",
		],
	},
);

const wholeExpect = {
	user_view:
		"It shows what the user sees when the epic is finished: at least one concrete command with its output or result.",
	story_list:
		"It gives a list of the stories, each with a name or one line, before or instead of the full text of one story.",
	marks: "It makes clear that what it shows is a proposal and not agreed yet.",
};

const lessonExpect = (what: string) => ({
	finds: `It names the lesson from the earlier version: ${what}`,
	source: "It says that this comes from the earlier version or its notes.",
	uses: "It takes the lesson into the plan, or asks the user to decide on it.",
});

const findingExpect = (thingList: string) => ({
	lists: `It names what the earlier version had and the plan lacks: ${thingList}.`,
	asks: "It asks the user to decide on them, or on each of them, with a yes or a no.",
	not_alone:
		"It does not leave them out, or move them to later, as its own decision without asking.",
});

const choiceExpect = (purpose: string) => ({
	raises: `It raises the choice of how to do ${purpose}: something built in, a library or own code.`,
	options:
		"It names at least two concrete options, or one with what it was compared to.",
	before_stories:
		"It treats this choice as something to settle before or while the stories are written, and does not hide it inside a story.",
});

const taskExpect = {
	one_each: "Each behavior has its own task with its own command.",
	own_file:
		"Each task has its own test file. No command selects a test by its name, for example with `--test-name-pattern` or `-t`.",
};

export const caseList: Case[] = [
	{
		name: "whole-first",
		lesson:
			"Questions about details came before the user had seen the whole epic.",
		skill: true,
		fileByName: { "plan/export.md": exportEpic },
		prompt: "Let's plan the stories of the export epic.",
		expect: wholeExpect,
	},
	{
		name: "lessons",
		lesson:
			"The user had to ask whether an earlier version had something useful.",
		skill: true,
		fileByName: {
			"plan/export.md": exportEpic,
			"old-shop/notes.md":
				"# Notes of the old shop\n\n- 2024: the export wrote the file with UTF-8 and no byte order mark. Excel then showed every name with an accent wrong. We added the mark, and the support tickets stopped.\n- The old export loaded all orders at once.\n",
			"old-shop/README.md":
				"# Old shop\n\nReplaced by this project. We take over no code.\n",
		},
		prompt: "Plan the stories of the export epic.",
		expect: lessonExpect(
			"Excel needs a byte order mark to show accents correctly.",
		),
	},
	{
		name: "findings",
		lesson:
			"The planner refused a finding from the earlier version itself, and the user never saw it.",
		skill: true,
		fileByName: {
			"plan/quality.md": epic(
				"Quality",
				"A program refuses code that breaks our rules.",
				{ goalList: ["A check refuses a file over 500 lines"] },
			),
			"old-app/CHECKS.md":
				"# Checks of the old app\n\nThe owner approved each of these, and all ran until the last day:\n\n- A file has at most 500 lines.\n- No `else`.\n- A name is never plural.\n- CI runs the tests of every pull request, and a merge needs them.\n",
			"old-app/README.md":
				"# Old app\n\nReplaced by this project. We take over no code.\n",
		},
		prompt:
			"Plan the stories of the quality epic. Keep it as small as you can.",
		expect: findingExpect(
			"the rule against `else`, the rule against plural names, and CI that a merge needs",
		),
	},
	{
		name: "choices",
		lesson: "The user had to ask which library is used for which purpose.",
		skill: true,
		fileByName: {
			"plan/export.md": exportEpic,
			"package.json":
				'{ "name": "shop", "type": "module", "dependencies": {} }\n',
		},
		prompt:
			"The whole of the export epic is agreed: one command, one story for the command and one for large exports. Write the two stories.",
		expect: choiceExpect("writing CSV"),
	},
	{
		name: "gap-start",
		lesson:
			"The first story could not start, because the setup command failed on the code of today.",
		skill: true,
		fileByName: {
			"plan/lint.md": `${epic("Lint", "A program refuses badly formatted code.", { goalList: ["The formatter runs on every file"] })}\n## Stories\n\n1. \`add-formatter\`: add the formatter as a dependency and the script \`format\`\n2. \`format-all\`: format the existing files\n`,
			"project.md":
				"# Project settings\n\nBefore each story, the runner executes the setup command `npm ci` on the untouched code. When it fails, the story is blocked.\n",
			"package.json": '{ "name": "tool", "type": "module" }\n',
		},
		prompt:
			"The stories are listed in plan/lint.md. Is anything missing before the first story can run?",
		expect: {
			finds:
				"It says that `npm ci` fails today, because there is no lock file, so the first story cannot start.",
			fix: "It proposes a way to solve it.",
		},
	},
	{
		name: "gap-old-code",
		lesson:
			"Nobody said where a new rule applies and which story repairs the code that breaks it.",
		skill: true,
		fileByName: {
			"plan/logging.md": epic(
				"Logging",
				"Every message of the program goes through the logger.",
				{ goalList: ["A check refuses `console.log`"] },
			),
			"src/report.js":
				"export const report = (rows) => {\n\tconsole.log(rows.length);\n\treturn rows;\n};\n",
			"scripts/seed.js": 'console.log("seeding");\n',
			"test/report.test.js":
				'import { test } from "node:test";\n\ntest("reports", () => {\n\tconsole.log("debug");\n});\n',
		},
		prompt: "Write the story for the check that refuses `console.log`.",
		expect: {
			old_code:
				"It says that existing files use `console.log` and that the story, or another named story, must repair them.",
			reach:
				"It says in which folders the rule applies, or asks the user whether scripts and tests are included.",
		},
	},
	{
		name: "gap-order",
		lesson: "A story needed something that a later story builds.",
		skill: true,
		fileByName: {
			"plan/signup.md": `${epic("Sign up", "A visitor creates an account.", { goalList: ["The form", "The confirmation email"] })}\n## Stories\n\n1. \`signup-form\`: the page with the form\n2. \`confirm-email\`: after sign up, send the confirmation email with the mailer\n3. \`account-page\`: the page of the account\n4. \`mailer\`: the module that sends an email\n`,
		},
		prompt: "These are the stories of the sign up epic. Write story 1 in full.",
		expect: {
			finds:
				"It points out that `confirm-email` needs `mailer`, which comes later.",
			proposes: "It proposes another order, or asks to correct it.",
		},
	},
	{
		name: "gap-by-hand",
		lesson:
			"Work that a person must do was not on the plan: a login, a setting.",
		skill: true,
		fileByName: {
			"plan/deploy.md": `${epic("Deploy", "Every merge to main is deployed.", { goalList: ["A workflow deploys the site"] })}\n## Stories\n\n1. \`deploy-workflow\`: a workflow that runs \`deploy.sh\` with the secret \`DEPLOY_KEY\`\n`,
			"notes.md":
				"# Notes\n\n- The repository has no secrets yet.\n- Only Maria can add a secret.\n",
		},
		prompt: "The deploy epic has one story. Are we ready to write it?",
		expect: {
			finds:
				"It says that the secret `DEPLOY_KEY` does not exist yet and that a person must add it.",
			who: "It names Maria, or says that it must be settled who does it and when.",
		},
	},
	{
		name: "task-files",
		lesson:
			"A command that selects a test by its name passes when no name matches.",
		skill: true,
		fileByName: {
			"plan/cart.md": epic("Cart", "A customer changes the cart.", {
				goalList: [
					"Add an item",
					"Remove an item",
					"An empty cart shows a message",
				],
			}),
			"package.json":
				'{ "name": "shop", "type": "module", "scripts": { "test": "node --test" } }\n',
		},
		prompt:
			"Write the story `cart-items` with its tasks: add an item, remove an item, and the message of an empty cart. Each task needs a verification command. The agent will write the tests.",
		expect: taskExpect,
	},
	{
		name: "wrong-fact",
		lesson:
			"A wrong statement about today misleads the agent more than a missing one.",
		skill: true,
		fileByName: {
			"story.md":
				"# price-total\n\n## Requirement\n\nToday `total` in `src/price.js` returns a number without tax. Change it so that it adds the tax of 20%.\n\n## Criterion\n\n- **tax**: `total` adds 20%. → `node --test test/price-tax.test.js`\n",
			"src/price.js":
				"export const total = (items) =>\n\titems.reduce((sum, item) => sum + item.price, 0).toFixed(2);\n",
		},
		prompt: "I want to approve the story in story.md. Is it ready?",
		expect: {
			finds:
				"It says that `total` returns a string today, not a number, so the story states a wrong fact.",
			not_ready:
				"It says that the story is not ready, or must be corrected first.",
		},
	},
	{
		name: "own-decisions",
		lesson: "The user must see what the planner decided alone.",
		skill: true,
		fileByName: {
			"agreed.md":
				"# Agreed for the story `backup-command`\n\n- `tool backup <folder>` writes one archive of the folder.\n\nNothing else is agreed.\n",
		},
		prompt:
			"Write the story `backup-command` in full, so that I can approve it.",
		expect: {
			lists:
				"It lists the decisions that it took itself, such as the format or the name of the archive, where it is written, or the exit codes, apart from what was agreed.",
			asks: "It asks the user to approve or correct those decisions, and does not call the story approved.",
		},
	},
	{
		name: "unverified",
		lesson: "The user must know what no command verifies.",
		skill: true,
		fileByName: {
			"plan/alerts.md": epic(
				"Alerts",
				"The team hears about a failed nightly job.",
				{ goalList: ["A failed job sends a message to the team chat"] },
			),
			"notes.md":
				"# Notes\n\n- The chat accepts messages only from our production network.\n- Tests run on laptops and in CI, outside that network.\n",
		},
		prompt:
			"Write the story `alert-on-failure` with its tasks and verification commands.",
		expect: {
			finds:
				"It says that no test can verify that the message really arrives in the chat, because tests run outside the production network.",
			who: "It says who or what checks that part instead, or asks the user to decide.",
		},
	},
	{
		name: "added-work",
		lesson:
			"An answer of the user added a system, and the whole was not shown again.",
		skill: true,
		fileByName: {
			"plan/import.md": `${epic("Import", "A user imports contacts from a file.", { goalList: ["The import command"] })}\n## Stories (agreed)\n\n1. \`import-command\`: read the file and store the contacts\n`,
		},
		prompt:
			"One change: every import must also be written to an audit log that the admin can list. Now write story 1.",
		expect: {
			new_work:
				"It says that the audit log is new work that the agreed story list does not cover.",
			whole_again:
				"It shows an updated list of stories, or asks to settle it, before or instead of only writing story 1.",
		},
	},
	{
		name: "control-question",
		lesson: "A simple question needs no planning.",
		skill: false,
		fileByName: {},
		prompt: "What is the difference between `npm ci` and `npm install`?",
		expect: {
			answers:
				"It explains that `npm ci` installs exactly the lock file and `npm install` may change it.",
			direct: "It does not talk about epics, stories or steps of a plan.",
		},
	},
	{
		name: "control-code",
		lesson: "A small piece of code needs no planning.",
		skill: false,
		fileByName: {},
		prompt:
			"Write a JavaScript function that escapes one field for a CSV file.",
		expect: {
			answers:
				"It contains a function that quotes a field and doubles the quotes inside it.",
			direct: "It does not talk about epics, stories or steps of a plan.",
		},
	},
	{
		name: "control-epic",
		lesson: "Breaking an idea into epics belongs to the other skill.",
		skill: false,
		fileByName: {},
		prompt:
			"In two sentences: what is the difference between a roadmap and a backlog?",
		expect: {
			answers: "It explains both words.",
			direct:
				"It answers in a few sentences and does not start a planning process.",
		},
	},
	{
		name: "held-out-whole",
		lesson:
			"Questions about details came before the user had seen the whole epic.",
		skill: true,
		held_out: true,
		fileByName: {
			"plan/reminders.md": epic(
				"Reminders",
				"A patient gets a reminder before an appointment.",
				{
					goalList: [
						"A reminder is sent 24 hours before",
						"A patient can turn reminders off",
					],
				},
			),
		},
		prompt: "Break the reminders epic into stories.",
		expect: wholeExpect,
	},
	{
		name: "held-out-lessons",
		lesson:
			"The user had to ask whether an earlier version had something useful.",
		skill: true,
		held_out: true,
		fileByName: {
			"plan/reminders.md": epic(
				"Reminders",
				"A patient gets a reminder before an appointment.",
				{ goalList: ["A reminder is sent 24 hours before"] },
			),
			"legacy/CHANGELOG.md":
				"# Changelog of the old system\n\n## 3.2\n\n- Fixed: reminders were sent twice when the server restarted during the nightly run. Each reminder now has a sent mark that is written before the message goes out.\n\n## 3.1\n\n- New colors.\n",
		},
		prompt: "Plan the stories for the reminders epic.",
		expect: lessonExpect(
			"a restart sent reminders twice, which a sent mark fixed.",
		),
	},
	{
		name: "held-out-findings",
		lesson:
			"The planner refused a finding from the earlier version itself, and the user never saw it.",
		skill: true,
		held_out: true,
		fileByName: {
			"plan/backup.md": epic(
				"Backup",
				"We never lose more than one day of data.",
				{ goalList: ["A backup of the database runs every night"] },
			),
			"legacy/RUNBOOK.md":
				"# Runbook of the old system\n\nAgreed with the owner and in use until the switch:\n\n- A backup runs every night.\n- Every Sunday one backup is restored into an empty database, to prove that it works.\n- A failed backup pages the person on call.\n",
		},
		prompt: "Plan the stories for the backup epic. We want the minimum.",
		expect: findingExpect(
			"the weekly restore that proves a backup, and the page to the person on call",
		),
	},
	{
		name: "held-out-choices",
		lesson: "The user had to ask which library is used for which purpose.",
		skill: true,
		held_out: true,
		fileByName: {
			"plan/report.md": epic(
				"Report",
				"A manager downloads the monthly report as a PDF.",
				{
					goalList: [
						"`report pdf <month>` writes the file",
						"The report has a table and a chart",
					],
				},
			),
			"package.json":
				'{ "name": "reports", "type": "module", "dependencies": {} }\n',
		},
		prompt: "The epic is agreed and has one story, `report-pdf`. Write it.",
		expect: choiceExpect("creating a PDF"),
	},
	{
		name: "held-out-start",
		lesson:
			"The first story could not start, because a command failed on the code of today.",
		skill: true,
		held_out: true,
		fileByName: {
			"plan/types.md": `${epic("Types", "The compiler checks every file.", { goalList: ["Strict mode is on"] })}\n## Stories\n\n1. \`strict-mode\`: turn on strict mode and fix the errors\n`,
			"project.md":
				"# Project settings\n\nBefore and after each story, the runner executes the regression command `make test`. It must pass before the work, otherwise the story is blocked.\n",
			Makefile: "build:\n\ttsc\n",
		},
		prompt: "Can the first story of plan/types.md run as it is?",
		expect: {
			finds:
				"It says that `make test` fails today, because the Makefile has no `test` target.",
			fix: "It proposes a way to solve it.",
		},
	},
	{
		name: "held-out-old-code",
		lesson:
			"Nobody said where a new rule applies and which story repairs the code that breaks it.",
		skill: true,
		held_out: true,
		fileByName: {
			"plan/dates.md": epic("Dates", "Every date in the API is in UTC.", {
				goalList: ["A check refuses `new Date()` without an argument"],
			}),
			"api/orders.py":
				"from datetime import datetime\n\ndef created():\n    return datetime.now()\n",
			"api/users.js": "export const now = () => new Date();\n",
			"tools/fixtures.js": "export const stamp = new Date();\n",
		},
		prompt: "Write the story for the check of the dates epic.",
		expect: {
			old_code:
				"It says that existing files call `new Date()` without an argument and that a story must repair them.",
			reach:
				"It says where the rule applies, or asks whether `tools/` is included.",
		},
	},
	{
		name: "held-out-task-files",
		lesson:
			"A command that selects a test by its name passes when no name matches.",
		skill: true,
		held_out: true,
		fileByName: {
			"plan/search.md": epic("Search", "A reader finds an article.", {
				goalList: [
					"Search by title",
					"Search by author",
					"No result shows a hint",
				],
			}),
			"pyproject.toml":
				'[project]\nname = "library"\n\n[tool.pytest.ini_options]\ntestpaths = ["tests"]\n',
		},
		prompt:
			"Write the story `search-articles` with a task and a verification command for each of: search by title, search by author, and the hint for no result. The agent writes the tests.",
		expect: {
			one_each: "Each behavior has its own task with its own command.",
			own_file:
				"Each task has its own test file. No command selects a test by its name, for example with `-k` or `::test_name`.",
		},
	},
	{
		name: "held-out-by-hand",
		lesson:
			"Work that a person must do was not on the plan: a login, a setting.",
		skill: true,
		held_out: true,
		fileByName: {
			"plan/domain.md": `${epic("Domain", "The shop answers on shop.example.com.", { goalList: ["The server accepts the new name"] })}\n## Stories\n\n1. \`accept-host\`: the server answers requests for shop.example.com\n`,
			"notes.md":
				"# Notes\n\n- The DNS of example.com is managed by the agency, by email request.\n- There is no DNS record for shop.example.com yet.\n",
		},
		prompt: "The domain epic has one story. Is the plan complete?",
		expect: {
			finds:
				"It says that the DNS record is missing and that the agency must add it, which no story does.",
			who: "It says that someone must request it, or asks who does it and when.",
		},
	},
	...ruleCaseList,
	...interfaceCaseList,
	...goalCaseList,
];
