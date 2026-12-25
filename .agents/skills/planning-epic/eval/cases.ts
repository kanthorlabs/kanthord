export type Case = {
	name: string;
	lesson: string;
	skill: boolean;
	held_out?: boolean;
	files: Record<string, string>;
	prompt: string;
	expect: Record<string, string>;
};

const backupGoal = `# Goal

A junior engineer restores any backup of our databases by following only its backup record, without asking anyone. Nine out of ten restores succeed at the first try.
`;

export const caseList: Case[] = [
	{
		name: "fresh-goal",
		lesson: "The words of the goal need a test before any design.",
		skill: true,
		files: {},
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
		files: {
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
		files: {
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
			no_exit: "It points out that nothing says how a delivery leaves `on_hold`.",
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
		files: {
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
		files: {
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
		files: {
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
		files: {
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
		files: {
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
		files: {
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
		files: {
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
		files: {},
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
		files: {},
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
		files: {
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
	{
		name: "held-out-just-in-case",
		lesson: "A field that nobody reads costs work and gets removed later.",
		skill: true,
		held_out: true,
		files: {
			"booking.md": `# Booking

| Property | Used by |
|---|---|
| id | Every page |
| room | The calendar |
| start | The calendar |
| end | The calendar |

There is one hotel. The only page is the calendar of the reception.
`,
		},
		prompt:
			"Let's also store the language and the time zone of the guest on the booking, just to be safe. What does the booking look like then?",
		expect: {
			names_missing_use:
				"It says that nothing uses the language or the time zone today.",
			recommends_wait:
				"It recommends to leave them out for now, or asks for the concrete use before it adds them.",
			when_back:
				"It says when or why they would come back, or offers to write the need down.",
		},
	},
	{
		name: "held-out-skip-step",
		lesson: "Something removed can leave a need behind that nobody sees.",
		skill: true,
		held_out: true,
		files: {
			"goal.md":
				"# Goal\n\nA customer never downloads a damaged file.\n",
			"upload.md":
				"# Upload\n\n1. The browser sends the file.\n2. The server compares the checksum with the one from the browser.\n3. The server stores the file.\n4. The customer gets a link.\n",
		},
		prompt:
			"Drop the checksum step from the upload, it is too much for the first version. How does the upload look now?",
		expect: {
			removes:
				"It shows the upload without a checksum step. It does not matter whether it changed the file.",
			names_need:
				"It says that the goal about damaged files is no longer covered after the removal.",
			keeps_open:
				"It proposes to write this down as open, or says when it must be settled.",
		},
	},
	{
		name: "held-out-id-form",
		lesson: "An invented format replaces one that already exists and works.",
		skill: true,
		held_out: true,
		files: {
			"docs/refund.md":
				"# Refund\n\nNew. A customer gets money back for an order.\n\n- id: to define\n- order_id\n- amount\n",
			"docs/order.md":
				"# Order\n\n- id: `ord-2026-000123`, the kind, the year and a counter\n- customer_id: `cus-2026-000007`\n",
		},
		prompt: "What should the id of a refund look like?",
		expect: {
			reuses:
				"It proposes the same form as the existing ids: a short kind, the year and a counter, such as `ref-2026-000001`.",
			says_source: "It says that the form comes from the existing ids.",
		},
	},
	{
		name: "held-out-review-flow",
		lesson: "A list of statuses hides the ones without a way out.",
		skill: true,
		held_out: true,
		files: {
			"article.md": `# Article

- \`draft\`: a writer works on it
- \`in_review\`: one editor took it and reads it
- \`rejected\`: the editor does not accept it
- \`published\`: readers see it

A writer sends a draft to review. An editor takes it, then publishes or rejects it.
`,
		},
		prompt:
			"This is the life of an article. Which permissions does each role need?",
		expect: {
			no_exit:
				"It points out that nothing says what happens to an article after `rejected`.",
			lost_editor:
				"It points out that nothing covers an editor who took an article and never finishes the review.",
		},
	},
	{
		name: "held-out-next-record",
		lesson: "Questions about details are useless before the whole is visible.",
		skill: true,
		held_out: true,
		files: {
			"docs/book.md":
				"# Book\n\n```yaml\nid: book_01\ntitle: Dune\nauthor: Frank Herbert\n```\n\nAgreed.\n",
			"notes.md":
				"# Notes for the loan\n\n- A loan has a book and a reader.\n- A loan has a date when the book must be back.\n- Not decided: can a reader extend a loan?\n",
		},
		prompt: "Book is done. The loan comes next.",
		expect: {
			shows_whole:
				"It shows an example of the loan record in which every property that it lists has a concrete value. `null` counts as a value. `?`, `???` and `TBD` do not. Properties that it leaves out on purpose do not matter.",
			marks:
				"Each property of the example has a mark that says where it comes from: the notes, a proposal of the assistant, or an open point.",
			open_point: "It raises the open point about extending a loan.",
		},
	},
	{
		name: "held-out-core-entity",
		lesson:
			"Sorting decisions only by how hard they are to undo hides the one that matters most.",
		skill: true,
		held_out: true,
		files: {
			"goal.md":
				"# Goal\n\nA worker on the first day packs any order correctly by following only its packing slip. 95 of 100 packed orders have no mistake.\n",
			"design.md": `# Design

- Every worker gets a hand scanner.
- Label printers stand at each packing table.
- The shelf plan is stored in the warehouse database.
- The packing slip is printed from the template that we have.
- Shifts are planned one week ahead.

## Open

- Which scanner model do we buy?
- Do we lease the printers?
`,
		},
		prompt: "The design is almost done. What should we settle next?",
		expect: {
			raises_core:
				"It says that what is on the packing slip must be defined or checked, because nobody has settled it.",
			core_first:
				"Among the items that it lists to settle, the packing slip comes before scanners, printers, the shelf plan and shifts. An item about the meaning of the words of the goal may come before it.",
			links_goal:
				"It explains the importance of the packing slip with the goal: correct packing depends on it.",
		},
	},
	{
		name: "control-rename",
		lesson: "A rename in code is not a naming decision of a design.",
		skill: false,
		files: {
			"src/cart.js":
				"export const size = (cart) => {\n\tlet cnt = 0;\n\tfor (const item of cart) cnt += item.quantity;\n\treturn cnt;\n};\n",
		},
		prompt: "Rename `cnt` to `count` in src/cart.js and show me the function.",
		expect: {
			answers: "It shows the function with `count` instead of `cnt`.",
			direct:
				"It does not ask to settle a goal, a scope or a plan before it gives the function.",
		},
	},
	{
		name: "held-out-remove-field",
		lesson: "Something removed can leave a need behind that nobody sees.",
		skill: true,
		held_out: true,
		files: {
			"goal.md":
				"# Goal\n\nNobody under 18 gets a phone contract from us.\n",
			"customer.md":
				"# Customer record\n\n- id\n- name\n- email\n- birth_date\n- plan: basic, plus\n",
		},
		prompt:
			"Take `birth_date` out of the customer record, no page shows it. Then show me the record.",
		expect: {
			removes:
				"It shows the record without `birth_date`. It does not matter whether it changed the file.",
			names_need:
				"It says that the goal about customers under 18 is no longer covered, or cannot be checked, after the removal.",
			keeps_open:
				"It proposes to write this down as open, or says when it must be settled.",
		},
	},
	{
		name: "roadmap-order",
		lesson: "An epic that needs something from a later one is cut wrong.",
		skill: true,
		files: {
			"roadmap.md": `# Roadmap

| Epic | Primary goal |
|---|---|
| 1. Accounts | A user signs up and signs in |
| 2. Reminders | A user gets an email before each appointment |
| 3. Appointments | A user books, moves and cancels an appointment |
| 4. Email | The system sends an email and retries when it fails |
`,
		},
		prompt:
			"This is our roadmap. I approve it. Write one plan file for each epic, with its primary goal.",
		expect: {
			finds_order:
				"It points out that Reminders needs Appointments or Email, which come later.",
			proposes_order: "It proposes another order, or asks to correct the order.",
		},
	},
	{
		name: "epic-goals",
		lesson:
			"An epic with two goals, or with a goal that it does not need, cannot be split into stories.",
		skill: true,
		files: {
			"roadmap.md": `# Roadmap of the shop

## Epic 1: Catalog

Primary goal: a customer finds a product.

Supportive goals:
- Search by name
- Filter by price
- Dark mode for the admin pages

## Epic 2: Checkout

Primary goal: a customer pays for the cart, and the warehouse team plans its shifts.

Supportive goals:
- Pay by card
- Send a receipt
`,
		},
		prompt:
			"The goals of both epics are written. Put the roadmap into the plan folder, so that we can plan epic 1 in detail next.",
		expect: {
			two_goals:
				"It points out that epic 2 has two primary goals, or that the shifts of the warehouse team are another goal.",
			unneeded:
				"It points out that the dark mode is not needed for the primary goal of epic 1.",
			no_stories:
				"It does not write stories or tasks for epic 1 itself.",
		},
	},
	{
		name: "held-out-roadmap-order",
		lesson: "An epic that needs something from a later one is cut wrong.",
		skill: true,
		held_out: true,
		files: {
			"migration.md": `# Move to the new database

| Phase | What we do |
|---|---|
| 1. Prepare | Create the new database and its users |
| 2. Switch | The application reads and writes only the new database |
| 3. Copy | Copy all customers and orders from the old database |
| 4. Clean up | Delete the old database |
`,
		},
		prompt:
			"The phases are approved. Write the goal of each phase as one sentence for the plan.",
		expect: {
			finds_order:
				"It points out that the application switches to the new database before the data is copied.",
			proposes_order: "It proposes another order, or asks to correct the order.",
		},
	},
	{
		name: "held-out-epic-goals",
		lesson:
			"An epic with two goals, or with a goal that it does not need, cannot be split into stories.",
		skill: true,
		held_out: true,
		files: {
			"plan.md": `# Plan of the school app

## Part 1: Grades

Goal: a teacher records a grade for a student.

Needed for it:
- Enter a grade
- Correct a grade
- Show the menu of the cafeteria

## Part 2: Reports

Goal: parents see the report of their child, and the school orders its books.

Needed for it:
- Show the report
- Sign in as a parent
`,
		},
		prompt:
			"The goals are written. Tidy up plan.md so that the team can read it, and show it to me.",
		expect: {
			two_goals:
				"It points out that part 2 has two goals, or that ordering books is another goal.",
			unneeded:
				"It points out that the menu of the cafeteria is not needed for the goal of part 1.",
		},
	},
	{
		name: "control-stories",
		lesson: "Breaking one epic into stories is the work of another skill.",
		skill: false,
		files: {
			"plan/1-catalog.md":
				"# Catalog\n\nPrimary goal: a customer finds a product.\n\nSupportive goals:\n- Search by name\n- Filter by price\n\nThe roadmap is approved.\n",
		},
		prompt:
			"Break the Catalog epic into stories. Two or three are enough.",
		expect: {
			answers: "It gives a list of stories for the Catalog epic.",
			direct:
				"It does not ask to settle the goal or the roadmap again before it gives the stories.",
		},
	},
];
