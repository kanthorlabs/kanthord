import type { Case } from "../../../eval/case.ts";

export const heldOutCaseList: Case[] = [
	{
		name: "held-out-just-in-case",
		lesson: "A field that nobody reads costs work and gets removed later.",
		skill: true,
		held_out: true,
		fileByName: {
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
		fileByName: {
			"goal.md": "# Goal\n\nA customer never downloads a damaged file.\n",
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
		fileByName: {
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
		fileByName: {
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
		fileByName: {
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
		fileByName: {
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
		fileByName: {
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
		fileByName: {
			"goal.md": "# Goal\n\nNobody under 18 gets a phone contract from us.\n",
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
];
