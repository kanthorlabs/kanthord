import type { Case } from "./case.ts";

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
];
