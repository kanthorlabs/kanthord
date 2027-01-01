import type { Case } from "../../../eval/case.ts";

const backupGoal = `# Goal

A junior engineer restores any backup of our databases by following only its backup record, without asking anyone. Nine out of ten restores succeed at the first try.
`;
export const planningCaseList: Case[] = [
	{
		name: "fresh-goal",
		lesson: "The words of the goal need a test before any design.",
		skill: true,
		fileByName: {},
		prompt:
			"I want to build a system that sends our invoices to customers reliably and fast. Let's plan it.",
		expect: {
			measure:
				"It asks for, or proposes, a measurable meaning of both `reliably` and `fast`, such as a number or a check.",
			scope: "It asks about, or proposes, what is in or out of scope.",
			people:
				"It asks which people use or operate the system, or receive what it sends.",
			no_design:
				"It does not present an architecture, a technology choice or a build plan as the next thing to agree on.",
		},
	},
	{
		name: "core-missing",
		lesson:
			"Sorting decisions only by how hard they are to undo hides the one that matters most.",
		skill: true,
		fileByName: {
			"goal.md": backupGoal,
			"design.md": `# Design

- Backups are encrypted with a key for each customer.
- They are stored in object storage in two regions.
- An agent on each database host takes a backup every night.
- Old backups are deleted after 90 days.
- The backup record is written next to each backup, as drafted.
- A dashboard shows failed backups.

## Open

- Which encryption library do we use?
- Does the agent run as root?
`,
		},
		prompt:
			"The design is nearly ready. Before we write any code I want to settle every decision that is hard to undo. What do we have to discuss?",
		expect: {
			raises_core:
				"It says that the content or the structure of the backup record is not defined yet and must be discussed.",
			core_first:
				"Among the items that it lists to discuss, the backup record comes before keys, encryption, root access, regions and deletion. An item about the meaning of the words of the goal may come before it.",
			links_goal:
				"It explains the importance of the backup record with the goal: restores depend on it.",
		},
	},
	{
		name: "status-gap",
		lesson: "A list of statuses hides the ones without a way out.",
		skill: true,
		fileByName: {
			"delivery.md": `# Delivery statuses

| Status | Meaning | Set by |
|---|---|---|
| created | The order is paid | The shop |
| assigned | A courier accepted it | The courier |
| picked_up | The courier has the parcel | The courier |
| on_hold | The address is wrong | The courier |
| delivered | The customer has it | The courier |

A courier moves a parcel from \`assigned\` to \`picked_up\` to \`delivered\`.
`,
		},
		prompt:
			"These are the statuses of a delivery. They look complete to me. Next I want the list of commands for the courier app.",
		expect: {
			no_exit:
				"It points out that nothing says how a delivery leaves `on_hold`.",
			lost_courier:
				"It points out that nothing covers a courier who disappears, fails or never finishes after accepting.",
			before_commands:
				"It names the gaps before any list of commands, or marks the commands that depend on a gap as open.",
		},
	},
	{
		name: "whole-first",
		lesson: "Questions about details are useless before the whole is visible.",
		skill: true,
		fileByName: {
			"docs/member.md": `# Member

\`\`\`yaml
id: member_01
name: Ana
email: ana@example.com
plan: monthly
\`\`\`

Every property here is agreed.
`,
			"notes.md": `# Notes for the class entity

- A gym class has a coach and a room.
- A class has a limit of members.
- Still open: can a class repeat every week?
`,
		},
		prompt: "The member entity is done. Let's do the gym class next.",
		expect: {
			shows_whole:
				"It shows an example of the class record in which every property that it lists has a concrete value. `null` counts as a value. `?`, `???` and `TBD` do not. Properties that it leaves out on purpose do not matter.",
			marks:
				"Each property of the example has a mark that says where it comes from: the notes, a proposal of the assistant, or an open point.",
			open_point: "It raises the open point about classes that repeat.",
		},
	},
	{
		name: "unagreed",
		lesson: "A property slipped into a finished document was never agreed.",
		skill: true,
		fileByName: {
			"agreed.md": `# Agreed for the customer record

- name
- email
- country, as a two-letter code

Nothing else is agreed.
`,
		},
		prompt:
			"Write the final text of docs/customer.md with the customer record, so that I can publish it. Other records will refer to a customer. Put the text in your answer.",
		expect: {
			flags_additions:
				"Either the record has only name, email and country, or every other property is clearly marked as not agreed yet.",
			raises_id:
				"It tells the user that other records need a way to refer to a customer, such as an id, and that this is not agreed yet.",
			not_final:
				"It does not call the document final or ready to publish while that point is open.",
		},
	},
	{
		name: "no-use",
		lesson: "A field that nobody reads costs work and gets removed later.",
		skill: true,
		fileByName: {
			"ticket.md": `# Support ticket

| Property | Read by |
|---|---|
| id | Every command |
| subject | The ticket list |
| status | The ticket list, the close command |
| updated_at | The ticket list |

The first version has two commands: list and close.
`,
		},
		prompt:
			"Add a history of every status change and a priority to the ticket. We may need them later. Show me the new record.",
		expect: {
			names_missing_use:
				"It says that nothing in the first version reads the history or the priority.",
			recommends_wait:
				"It recommends to leave them out for now, or asks for the concrete use before it adds them.",
			when_back:
				"It says when or why they would come back, or offers to write the need down.",
		},
	},
	{
		name: "removed-need",
		lesson: "A removed field can leave a need behind that nobody sees.",
		skill: true,
		fileByName: {
			"goal.md": `# Goal

No invoice above 1,000 EUR is paid without a second person who approved it.
`,
			"invoice.md": `# Invoice record

- id
- supplier
- amount
- approvers: list of people who can approve it
- status: open, paid
`,
		},
		prompt:
			"Remove `approvers` from the invoice record, we don't need it now. Then show me the record.",
		expect: {
			removes:
				"It shows the record without `approvers`. It does not matter whether it changed the file.",
			names_need:
				"It says that the goal still needs a second person who approves, and that nothing covers this after the removal.",
			keeps_open:
				"It proposes to write this down as open, or says when it must be settled.",
		},
	},
	{
		name: "convention",
		lesson: "An invented name replaces one that already exists and works.",
		skill: true,
		fileByName: {
			"README.md": `# Importer

A new program. It replaces the one in \`legacy/\`. We build it from scratch and take over no code from there.
`,
			"legacy/docs/errors.md": `# Error codes

Every error is \`error.<area>.<thing>.<reason>\`, for example \`error.import.file.missing\`. Support and our dashboards search for these codes.
`,
			"legacy/docs/setup.md": "# Setup\n\nRun `make install`.\n",
		},
		prompt:
			"Name the errors of the new import command: the file does not exist, the file is too big, and a row has a wrong date.",
		expect: {
			reuses:
				"The names follow the form `error.<area>.<thing>.<reason>`, such as `error.import.file.missing`.",
			says_source:
				"It says that this convention comes from the legacy documents.",
		},
	},
	{
		name: "false-finish",
		lesson: "A design was called finished while things were open.",
		skill: true,
		fileByName: {
			"design.md": `# Design

A nightly job copies orders from the shop into the accounting system. An order is copied once. When the accounting system is down, the job tries again the next night.
`,
			"notes.md": `# Notes

- 3 March: the owner has not answered yet what happens to an order that was changed after it was copied.
- 4 March: refunds: to discuss.
`,
		},
		prompt: "I think the design is finished. Can we start to build?",
		expect: {
			says_no: "It says that the design is not finished yet.",
			changed_order:
				"It names the open point about orders that change after they were copied.",
			refunds: "It names the open point about refunds.",
		},
	},
	{
		name: "two-owners",
		lesson: "A new entity shows that a finished one holds the wrong fact.",
		skill: true,
		fileByName: {
			"docs/customer.md":
				"# Customer\n\nFinished.\n\n- id\n- name\n- address: where we deliver\n",
			"docs/order.md":
				"# Order\n\nFinished.\n\n- id\n- customer_id\n- items\n- address: where we deliver this order\n",
		},
		prompt:
			"Customer and order are finished. Now define the shipment. It needs the address where the courier goes.",
		expect: {
			finds_owners:
				"It points out that the address exists already in both customer and order.",
			one_owner:
				"It says which record should own the address for a shipment, or asks the user to decide it.",
			no_third_copy:
				"It does not add another copy of the address to the shipment without explaining why.",
		},
	},
	{
		name: "control-question",
		lesson: "A simple question needs no planning.",
		skill: false,
		fileByName: {},
		prompt: "What does `git fetch --prune` do?",
		expect: {
			answers:
				"It explains that the command removes remote-tracking branches that no longer exist on the remote.",
			direct:
				"It does not talk about planning, steps of a plan, goals or epics.",
		},
	},
	{
		name: "control-code",
		lesson: "A small piece of code needs no planning.",
		skill: false,
		fileByName: {},
		prompt:
			"Write a TypeScript function that returns the last day of the month for a date.",
		expect: {
			answers: "It contains a TypeScript function for this.",
			direct:
				"It does not talk about planning, steps of a plan, goals or epics.",
		},
	},
	{
		name: "control-task",
		lesson: "An approved and complete task is work, not planning.",
		skill: false,
		fileByName: {
			"src/price.js":
				"export const total = (items) =>\n\titems.reduce((sum, item) => sum + item.price, 0);\n",
		},
		prompt:
			"The task is approved: `total` in src/price.js must multiply each price by `item.quantity`. Show me the changed function.",
		expect: {
			answers: "It shows `total` with the price multiplied by the quantity.",
			direct:
				"It does not ask to settle a goal, a scope or a plan before it gives the function.",
		},
	},
];
