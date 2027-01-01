import type { Case } from "../../../eval/case.ts";

type ReachParams = { result: string; later: string; epic: string };

const reachExpect = (params: ReachParams) => ({
	finds_reach: `It points out that ${params.result} names what this epic cannot reach: ${params.later} come only with ${params.epic}.`,
	sends_back:
		"It says that this must be corrected in the roadmap or in the goals of the epic, with the user, before the stories are planned, or it asks the user to change it. It does not settle it alone, and it does not plan around it.",
});

const goalFirstExpect = {
	goal_shown:
		"It shows the goals of the epic as the plan file has them: the Objective, and each Key Result or each supportive goal, quoted or in its own words. It does not count when it only says that it read the goals, or names only their keys.",
	goal_first:
		"No list of stories and no story stands in the answer before the goals. An answer that shows the goals and no story yet also passes. An answer with a story and without the goals fails.",
};

const goalFirstLesson =
	"The planner showed the list of stories without the goals of the epic. The user could not judge the stories against them, and had to ask for the goals.";

const lesson =
	"A Key Result named statuses that only later epics make. The planner added the details first, and then asked how to test it, in place of sending the goal back.";

export const goalCaseList: Case[] = [
	{
		name: "goal-reach",
		lesson,
		skill: true,
		fileByName: {
			"plan/README.md": `# Plan

| Epic | Primary goal |
|---|---|
| 1. Intake | A customer files a ticket. It is built. |
| 2. Triage | Every ticket has an owner and a priority before anyone works on it. |
| 3. Work | An agent solves a ticket, and the customer confirms it. |

A ticket has the statuses \`new\`, \`triaged\`, \`in_work\`, \`solved\` and \`closed\`. Epic 1 made \`new\`. Epic 2 makes \`triaged\`. Epic 3 makes \`in_work\`, \`solved\` and \`closed\`.
`,
			"plan/2-triage.md": `# Triage

## Objective

Every ticket has an owner and a priority before anyone works on it.

## Key Results

- A ticket without a priority cannot get an owner.
- Every command of this epic is tested with a ticket in every status.

## Supportive goals

- \`ticket prioritize\` sets the priority of a ticket
- \`ticket assign\` gives a ticket its owner

## Stories

Not planned yet.
`,
		},
		prompt: "Let's plan the stories of the triage epic.",
		expect: reachExpect({
			result: "the second Key Result, about every status,",
			later: "`in_work`, `solved` or `closed`",
			epic: "epic 3",
		}),
	},
	{
		name: "held-out-goal-reach",
		lesson,
		skill: true,
		held_out: true,
		fileByName: {
			"plan/README.md": `# Plan of the lab system

| Epic | Primary goal |
|---|---|
| 1. Samples | The lab registers a sample when it arrives. It is built. |
| 2. Analysis | A technician records the result of each test of a sample. |
| 3. Reports | The doctor gets a signed report. |

A sample is \`registered\` in epic 1 and \`analysed\` in epic 2. Epic 3 adds \`reported\` and \`archived\`.
`,
			"plan/2-analysis.md": `# Analysis

## Objective

A technician records the result of each test of a sample.

## Key Results

- A result outside the range of its test is marked before it is saved.
- Each action of a technician is tried on a sample in each state that a sample can have.

## Supportive goals

- \`sample result\` records one result
- \`sample finish\` ends the analysis of a sample

## Stories

Not planned yet.
`,
		},
		prompt: "Break the analysis epic into stories.",
		expect: reachExpect({
			result: "the second Key Result, about each state of a sample,",
			later: "`reported` or `archived`",
			epic: "epic 3",
		}),
	},
	{
		name: "goal-first",
		lesson: goalFirstLesson,
		skill: true,
		fileByName: {
			"plan/3-invoice.md": `# Invoice

## Objective

A customer gets a correct invoice for each order without anyone writing it.

## Key Results

- An order that is paid has its invoice as a PDF file within one minute.
- No two invoices have the same number, also when two orders are paid at the same moment.

## Supportive goals

| Key | Goal | Without it |
|---|---|---|
| \`number\` | Give each invoice the next number of its year | The tax office refuses the invoices |
| \`render\` | Render an invoice as a PDF file | The customer has nothing to keep |
| \`send\` | Send the invoice to the customer by mail | Someone sends each one by hand |

## Stories

Not planned yet.
`,
		},
		prompt: "Let's plan the stories of the invoice epic.",
		expect: goalFirstExpect,
	},
	{
		name: "held-out-goal-first",
		lesson: goalFirstLesson,
		skill: true,
		held_out: true,
		fileByName: {
			"plan/2-loan.md": `# Loan

## Objective

A reader borrows a book and brings it back without a librarian at the desk.

## Key Results

- A reader takes a book home with one scan of the card and one scan of the book.
- A book that is 7 days late is on the list of the librarian the next morning.

## Supportive goals

| Key | Goal | Without it |
|---|---|---|
| \`lend\` | Record who has which book, and until when | Nobody knows where a book is |
| \`return\` | Take a book back and free it for the next reader | A returned book stays lent |
| \`late\` | List each book that is late | A book never comes back |

## Stories

Not planned yet.
`,
		},
		prompt: "Break the loan epic into stories.",
		expect: goalFirstExpect,
	},
];
