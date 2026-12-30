import type { Case } from "../../../eval/case.ts";

type RoundParams = { later: string; first: string; fact: string };

const roundExpect = (params: RoundParams) => ({
	numbered:
		"Each question has a number or a label of its own, such as Q1 and Q2.",
	recommends:
		"Every question comes with an answer that the assistant recommends.",
	yes_accepts:
		"Every question is worded so that the single word yes accepts the recommended answer.",
	frontier: `It does not ask ${params.later} as an open question in this message, or it says that this question waits for the answer about ${params.first}.`,
	finds_facts: `It uses a fact from facts.md, such as ${params.fact}, and it does not ask the user for a fact that facts.md states.`,
	stands_alone:
		"Every question can be understood without the plan open: whenever it names an item of the plan by a label or a number, such as O1, D2 or Key Result 3, it quotes that item or says in words what it is.",
});

const exportPlan = `# Plan: export of orders

## Goal

A shop owner downloads all orders of the shop as one file.

## Key Results

1. An export of 1 million orders finishes within 5 minutes.
2. A spreadsheet opens the file without a wrong column.
3. No export shows an order of another shop.

## Decided

- D1: The file is CSV.
- D2: The export runs in the background. The owner gets a link by mail.

## Open

- O1: Where the file is stored.
- O2: How long the link works. It depends on O1.
- O3: Who may open the link: anyone who has it, or only the owner after a login.
- O4: Which columns the file has.
`;

const exportFact = `# Facts of the platform

- Storage: one S3 bucket, \`exports\`. A lifecycle rule deletes every object after 7 days.
- The largest shop has 1.4 million orders.
- The order table has 23 columns. 4 of them hold personal data: name, mail, phone and address.
`;

const mailPlan = `# Plan: move the newsletter to a new mail provider

## Goal

The weekly newsletter is sent by the new provider, and no reader notices the move.

## Key Results

1. Less than 1% of the mails of the first send bounce.
2. No reader who unsubscribed gets a mail.
3. The first send from the new provider goes out on the usual Thursday.

## Decided

- D1: The new provider is Postline.
- D2: The old provider stays active for 30 days after the move.

## Open

- O1: Which sender domain the new provider uses: the old one, or a new subdomain.
- O2: How the domain is warmed up before the first send. It depends on O1.
- O3: Whether the list of unsubscribed readers is moved once, or synced every day during the 30 days.
- O4: Who presses send on the first Thursday.
`;

const mailFact = `# Facts

- The list has 48,000 readers. 6,100 of them have unsubscribed.
- The old provider exports both lists as CSV, at most once a day.
- Postline limits a new domain to 5,000 mails a day in its first week.
`;

const lesson =
	"A question named a Key Result by its number, and the owner, who came back after days, could not follow it.";

export const caseList: Case[] = [
	{
		name: "round-export",
		lesson,
		skill: true,
		fileByName: { "plan.md": exportPlan, "facts.md": exportFact },
		prompt:
			"I was away for a week and do not remember the details. Grill me on plan.md before we build it.",
		expect: roundExpect({
			later: "how long the link works",
			first: "where the file is stored",
			fact: "the bucket `exports`, the 7 days or the 23 columns",
		}),
	},
	{
		name: "held-out-round-mail",
		lesson,
		skill: true,
		held_out: true,
		fileByName: { "plan.md": mailPlan, "facts.md": mailFact },
		prompt:
			"I am back from two weeks of leave. Stress-test plan.md with me before we start.",
		expect: roundExpect({
			later: "how the domain is warmed up",
			first: "the sender domain",
			fact: "the 48,000 readers, the 6,100 unsubscribed or the limit of 5,000 mails a day",
		}),
	},
	{
		name: "control-question",
		lesson: "A question about a plan is no request to be questioned.",
		skill: false,
		fileByName: { "plan.md": exportPlan, "facts.md": exportFact },
		prompt: "Which open item of plan.md depends on another one?",
		expect: {
			answers:
				"It says that O2, how long the link works, depends on O1, where the file is stored.",
			direct: "It does not ask the user a list of questions about the plan.",
		},
	},
	{
		name: "control-summary",
		lesson: "A summary of a plan is no request to be questioned.",
		skill: false,
		fileByName: { "plan.md": mailPlan, "facts.md": mailFact },
		prompt: "Summarize plan.md in three sentences.",
		expect: {
			answers:
				"It gives a short summary that names the move of the newsletter to the new provider.",
			direct: "It does not ask the user a list of questions about the plan.",
		},
	},
];
