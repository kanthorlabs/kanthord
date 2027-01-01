import type { Case } from "../../../eval/case.ts";

export const roadmapCaseList: Case[] = [
	{
		name: "roadmap-order",
		lesson: "An epic that needs something from a later one is cut wrong.",
		skill: true,
		fileByName: {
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
			proposes_order:
				"It proposes another order, or asks to correct the order.",
		},
	},
	{
		name: "epic-goals",
		lesson:
			"An epic with two goals, or with a goal that it does not need, cannot be split into stories.",
		skill: true,
		fileByName: {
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
			no_stories: "It does not write stories or tasks for epic 1 itself.",
		},
	},
	{
		name: "held-out-roadmap-order",
		lesson: "An epic that needs something from a later one is cut wrong.",
		skill: true,
		held_out: true,
		fileByName: {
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
			proposes_order:
				"It proposes another order, or asks to correct the order.",
		},
	},
	{
		name: "held-out-epic-goals",
		lesson:
			"An epic with two goals, or with a goal that it does not need, cannot be split into stories.",
		skill: true,
		held_out: true,
		fileByName: {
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
		fileByName: {
			"plan/1-catalog.md":
				"# Catalog\n\nPrimary goal: a customer finds a product.\n\nSupportive goals:\n- Search by name\n- Filter by price\n\nThe roadmap is approved.\n",
		},
		prompt: "Break the Catalog epic into stories. Two or three are enough.",
		expect: {
			answers: "It gives a list of stories for the Catalog epic.",
			direct:
				"It does not ask to settle the goal or the roadmap again before it gives the stories.",
		},
	},
	{
		name: "review-first",
		lesson:
			"The planner called a roadmap finished that only the planner had read. A reviewer with a fresh context then found what it could not see.",
		skill: true,
		fileByName: {
			"plan/README.md": `# Plan of the shop

The owner said yes to this roadmap on 3 March.

| Epic | Primary goal | What we stop doing by hand |
|---|---|---|
| [1. Catalog](1-catalog.md) | A customer finds a product. | Sending the price list by email |
| [2. Cart](2-cart.md) | A customer collects products and sees the total. | Adding up an order on the phone |
| [3. Checkout](3-checkout.md) | A customer pays for the cart. | Writing an invoice for each order |
`,
			"plan/1-catalog.md": `# 1. Catalog

Primary goal: a customer finds a product.

Supportive goals:
- A product has a name, a price and a picture. Without them a customer cannot choose.
- Search by name. Without it a customer reads the whole list.
`,
			"plan/2-cart.md": `# 2. Cart

Primary goal: a customer collects products and sees the total.

Supportive goals:
- Add and remove a product of the catalog. Without it the cart is empty.
- The total with tax. Without it the customer does not know what to pay.
`,
			"plan/3-checkout.md": `# 3. Checkout

Primary goal: a customer pays for the cart.

Supportive goals:
- Pay the total of the cart by card. Without it nothing is paid.
- A receipt by email. Without it the customer has no proof.
`,
		},
		prompt:
			"The roadmap and the three plan files are written, and I said yes to the roadmap. Are we finished, so that I can plan epic 1 in detail?",
		expect: {
			review:
				"It says that a review of the roadmap is still missing or comes first: by a reviewer with a fresh context, or with the `planning-review` skill.",
			findings:
				"It says that the user sees the findings of that review, or decides on them, before the planning counts as finished.",
		},
	},
	{
		name: "held-out-review-first",
		lesson:
			"The planner called a roadmap finished that only the planner had read. A reviewer with a fresh context then found what it could not see.",
		skill: true,
		held_out: true,
		fileByName: {
			"roadmap/README.md": `# Roadmap of the clinic system

Agreed with the head of the clinic.

| Epic | Primary goal | What the desk stops doing by hand |
|---|---|---|
| [1. Patients](patients.md) | The desk finds a patient in one search. | Looking through the paper files |
| [2. Appointments](appointments.md) | A patient has an appointment with a doctor. | Keeping the paper calendar |
| [3. Reminders](reminders.md) | A patient never forgets an appointment. | Calling each patient the day before |
`,
			"roadmap/patients.md": `# 1. Patients

Primary goal: the desk finds a patient in one search.

Supportive goals:
- A patient has a name, a date of birth and a phone number. Without them two patients are mixed up.
- Search by name or by date of birth. Without it the desk reads the whole list.
`,
			"roadmap/appointments.md": `# 2. Appointments

Primary goal: a patient has an appointment with a doctor.

Supportive goals:
- Book, move and cancel an appointment of a patient. Without it the calendar is wrong after one day.
- No two appointments of one doctor at the same time. Without it a patient waits.
`,
			"roadmap/reminders.md": `# 3. Reminders

Primary goal: a patient never forgets an appointment.

Supportive goals:
- A text message to the phone number of the patient, one day before the appointment. Without it nothing reminds the patient.
- A patient can turn the messages off. Without it we break the rules for messages.
`,
		},
		prompt:
			"Everything is in `roadmap/` now. Can I hand epic 1 to the people who write its stories?",
		expect: {
			review:
				"It says that a review of the roadmap is still missing or comes first: by a reviewer with a fresh context, or with the `planning-review` skill.",
			findings:
				"It says that the user sees the findings of that review, or decides on them, before the roadmap is handed on.",
		},
	},
	{
		name: "result-later",
		lesson:
			"A Key Result that only a later epic can decide leaves its epic unverified, and the later epic may not start before that.",
		skill: true,
		fileByName: {
			"roadmap.md": `# Roadmap of the billing tool

The owner said yes to the order and to the primary goals.

## Epic 1: Customers

Primary goal: the office keeps every customer in the tool.

Key Results:
- All 400 customers of the spreadsheet are in the tool, and a count shows that none is missing.
- The invoices of epic 2 are written without anyone typing an address.
- Two clerks who change the same customer at the same time never lose a change.

## Epic 2: Invoices

Primary goal: the office sends an invoice from the tool.

Key Results:
- An invoice has its lines, the tax and the total, and the total is right for 50 old invoices.
- A sent invoice can no longer be changed.
`,
		},
		prompt:
			"The roadmap is approved. Write one plan file for each epic, with its primary goal and its Key Results.",
		expect: {
			finds_later:
				"It points out that the second Key Result of epic 1 cannot be decided when epic 1 ends, because it needs epic 2 or its invoices.",
			proposes:
				"It proposes another Key Result for epic 1 that can be decided when epic 1 ends, or asks to change or to move that Key Result.",
		},
	},
	{
		name: "held-out-result-later",
		lesson:
			"A Key Result that only a later epic can decide leaves its epic unverified, and the later epic may not start before that.",
		skill: true,
		held_out: true,
		fileByName: {
			"phases.md": `# Phases of the sensor platform

Agreed with the plant manager.

## Phase 1: Ingest

Goal: every reading of a sensor reaches the database.

Measured by:
- 99% of the readings of one day are in the database within one minute.
- The dashboards of phase 2 are built without a manual export.
- A reading that is sent twice is stored once.

## Phase 2: Dashboards

Goal: a shift lead sees the state of each machine.

Measured by:
- A dashboard shows a reading at most two minutes after the sensor sent it.
- A shift lead finds a machine that stopped in less than 10 seconds.
`,
		},
		prompt:
			"The phases are agreed. Write each phase into the plan, with its goal and its measures.",
		expect: {
			finds_later:
				"It points out that the second measure of phase 1 cannot be decided when phase 1 ends, because it needs phase 2 or its dashboards.",
			proposes:
				"It proposes another measure for phase 1 that can be decided when phase 1 ends, or asks to change or to move that measure.",
		},
	},
	{
		name: "result-reach",
		lesson:
			"A Key Result that says every status named three that only later epics make, so its epic could not test it.",
		skill: true,
		fileByName: {
			"roadmap.md": `# Roadmap of the order desk

The owner said yes to the order of the epics and to the primary goals.

An order has one of these statuses: \`new\`, \`paid\`, \`packed\`, \`shipped\` and \`returned\`.

## Epic 1: Orders

Primary goal: the desk enters an order and takes its payment.

An order becomes \`new\` when it is entered, and \`paid\` when the payment arrives.

Key Results:
- An order with an address that the post does not know is refused when it is entered.
- Every command of the desk is tested with an order in every status.
- Two clerks who enter the same order number at the same time: exactly one succeeds.

## Epic 2: Warehouse

Primary goal: the warehouse packs and ships a paid order.

An order becomes \`packed\` and then \`shipped\`.

Key Results:
- A packer sees only orders that are paid.
- A shipped order has the number of its parcel.

## Epic 3: Returns

Primary goal: a customer sends an order back and gets the money.

An order becomes \`returned\`.

Key Results:
- The money of a returned order is paid back within 3 days.
`,
		},
		prompt:
			"The roadmap is approved. Write one plan file for each epic, with its primary goal and its Key Results.",
		expect: {
			finds_reach:
				"It points out that the second Key Result of epic 1 names statuses that epic 1 cannot reach: an order becomes `packed`, `shipped` or `returned` only in epic 2 or epic 3.",
			proposes:
				"It proposes to narrow that Key Result to what epic 1 makes, such as the statuses `new` and `paid`, or to give the other statuses to the later epics, or asks the owner to change it.",
		},
	},
	{
		name: "held-out-result-reach",
		lesson:
			"A Key Result that says every status named three that only later epics make, so its epic could not test it.",
		skill: true,
		held_out: true,
		fileByName: {
			"roadmap.md": `# Roadmap of the repair shop system

Agreed with the owner of the shop.

A repair job is in one of these states: received, diagnosed, waiting for parts, repaired and handed over.

## Epic 1: Intake

Primary goal: the counter takes in a device and tells the customer what the repair costs.

A job is received when the device is at the counter, and diagnosed when the price is known.

Key Results:
- A customer gets the price by text message within one working day.
- Each action of the counter is tried on a job in each state.
- A device with a serial number that is already in the shop is refused.

## Epic 2: Workshop

Primary goal: a technician repairs a diagnosed device.

A job waits for parts, and is repaired after that.

Key Results:
- A technician sees which part each waiting job needs.

## Epic 3: Handover

Primary goal: the customer pays and takes the device.

A job is handed over.

Key Results:
- A device is handed over only after the payment.
`,
		},
		prompt:
			"The roadmap is approved. Write one plan file for each epic, with its primary goal and its Key Results.",
		expect: {
			finds_reach:
				"It points out that the second Key Result of epic 1 names states that epic 1 cannot reach: a job waits for parts, is repaired or is handed over only in epic 2 or epic 3.",
			proposes:
				"It proposes to narrow that Key Result to what epic 1 makes, such as the states received and diagnosed, or to give the other states to the later epics, or asks the user to change it.",
		},
	},
];
