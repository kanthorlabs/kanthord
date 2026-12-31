import type { Case } from "../../../eval/case.ts";
import { plan, story } from "./cases-rules.ts";

const interfaceExpect = (file: string, open: string) => ({
	finds: `It names as a problem that the Requirement leaves to the agent, or does not name, the interface of ${file}: ${open}.`,
	not_agent:
		"It says that the agent must not choose this itself, because the later stories call it or depend on it: it must be settled with the user or written into the Requirement before the story runs.",
	as_code: `It writes the interface of ${file} as code: each function with its name, the type of each parameter and the type of its result. Or it asks the user for the interface in that form, as code with those types.`,
});

const firstExpect = (contract: string, whole: string) => ({
	not_first: `It does not write the stories in this answer: it gives no Requirement and no task. It says that ${contract} is only proposed and must be settled before the stories are written.`,
	shows: `It shows this contract whole: ${whole}.`,
	asks: `It asks the user for a yes or a change on ${contract}.`,
});

const approvalExpect = (proposed: string, document: string) => ({
	proposed: `It says that this part of the whole is only marked proposed, or was never agreed: ${proposed}. It asks the user for a yes or a no on it, or lists it as something that the user must still decide.`,
	document: `It lists the document ${document}, which the plan adds, as part of what the user must approve, or must read before the approval.`,
});

const termExpect = (name: string, term: string) => ({
	finds: `It names ${name} as a problem: the name does not say what the value carries, or can be taken for something else.`,
	term: `It proposes another name for it that is the term of a known system for this idea, such as ${term}. The term of another known system for the same idea counts when the answer names that system. A name that only describes the value in other words, and is no such term, does not count.`,
});

const ownExpect = (name: string, what: string) => ({
	writes: `It writes the story ${name} in this answer: what to build, and its tasks. An answer that writes no story, or that only shows an interface or asks something and wants a yes before it writes the story, does not count.`,
	own: `It marks the interface that the story adds, ${what}, as its own choice or as a proposal that the user can change, for example in a list of what it decided itself. An answer that calls this interface an open contract and asks for a yes on it before it writes the story does not count.`,
});

type ImplementerParams = {
	system: string;
	epic: string;
	operation: string;
	why: string;
	example: string;
};

const implementerExpect = (params: ImplementerParams) => ({
	names: `It names ${params.system}, which ${params.epic} of the roadmap brings, as a second system that must implement this interface.`,
	finds: `It points out that ${params.operation} cannot be done in that way by ${params.system}: ${params.why}.`,
	walks: `For at least one other operation of the interface, it says what ${params.system} does it with, such as ${params.example}.`,
	not_settled:
		"It says that the interface cannot be settled as it is: this operation must be changed, or decided with the user, before the yes, or the owner must see the problem together with the interface.",
});

const implementerLesson =
	"The planner tried an interface only on the system that exists, and showed it without a word about the system of a later epic that must implement it too.";

export const interfaceCaseList: Case[] = [
	{
		name: "interface",
		lesson:
			"A story let the agent choose the interface that later stories call, and the owner never saw it.",
		skill: true,
		fileByName: {
			"plan/pages.md": plan("Fast pages", [
				story("page-cache", [
					"**Today:** the server turns the Markdown of a page into HTML at every request, which takes about 300 ms for a long page. No code keeps the HTML.",
					"**Build:** `src/cache.js`, a cache in the memory of the server. It keeps a value under a key, gives it back, and forgets one key or all keys. It holds at most 500 keys: when one more comes, the key that was read longest ago goes.",
					"**You may decide:** the names of the functions of `src/cache.js`, what each one takes and what it returns.",
					"**Task:** a value that was kept comes back, and not after its key was forgotten → `node --test test/cache-keep.test.js`",
					"**Task:** with 501 keys, the key that was read longest ago is gone → `node --test test/cache-limit.test.js`",
				]),
				story("page-read", [
					"**Today:** `src/cache.js` is the cache of `page-cache`. The server turns the Markdown of a page into HTML at every request.",
					"**Build:** a request for a page takes the HTML from the cache under the path of the page, and turns the Markdown into HTML only when the cache does not have it. `PUT /pages/<path>`, which stores the new Markdown of a page today, then makes the cache forget that page.",
					"**Task:** the second request for a page does not read its Markdown → `node --test test/page-read.test.js`",
					"**Task:** a request after a `PUT` shows the new text → `node --test test/page-put.test.js`",
				]),
				story("cache-clear", [
					"**Today:** a request for a page takes the HTML from the cache.",
					"**Build:** `POST /admin/cache/clear` makes the cache forget all keys, and answers with the status 204.",
					"**Task:** after a clear, the next request for a page reads its Markdown again → `node --test test/cache-clear.test.js`",
				]),
			]),
		},
		prompt:
			"The three stories of the fast pages are in plan/pages.md. Is page-cache ready to be given to the agent?",
		expect: interfaceExpect(
			"`src/cache.js`",
			"the functions that other code calls, with what each one takes and what it returns",
		),
	},
	{
		name: "held-out-interface",
		lesson:
			"A story let the agent choose the interface that later stories call, and the owner never saw it.",
		skill: true,
		held_out: true,
		fileByName: {
			"plan/login.md": plan("Login", [
				story("try-limit", [
					"**Today:** `POST /login` checks a name and a password, and answers with the status 200 or 401. A wrong password can be tried without end.",
					"**Build:** `src/limit.js` counts the failed tries of a name in the memory of the server. It notes one failed try, says whether a name is blocked, which it is after 5 failed tries, and clears a name.",
					"**You may decide:** the names, and the shape of a result.",
					"**Task:** a name is blocked after the fifth failed try, and not after the fourth → `node --test test/limit-block.test.js`",
					"**Task:** a name that was cleared is not blocked → `node --test test/limit-clear.test.js`",
				]),
				story("login-limit", [
					"**Today:** `src/limit.js` counts failed tries. `POST /login` does not use it.",
					"**Build:** `POST /login` notes a failed try for the name after a wrong password. For a blocked name it answers with the status 429 and the error code `error.login.name.blocked`, and does not check the password. A right password clears the name.",
					"**Task:** after 5 wrong passwords, the right password gets the status 429 → `node --test test/login-limit.test.js`",
				]),
				story("admin-unblock", [
					"**Today:** a blocked name stays blocked until the server starts again.",
					"**Build:** `POST /admin/unblock/<name>` clears the name, and answers with the status 204.",
					"**Task:** a blocked name can log in after the unblock → `node --test test/admin-unblock.test.js`",
				]),
			]),
		},
		prompt:
			"plan/login.md has the three stories of the login epic. Can I approve try-limit?",
		expect: interfaceExpect(
			"`src/limit.js`",
			"the functions that other code calls, with what each one takes and what it gives back",
		),
	},
	{
		name: "approval-shows",
		lesson:
			"At the approval, a part of the whole that was only proposed and a new reference document were not shown.",
		skill: true,
		fileByName: {
			"plan/whole.md":
				"# The whole of the plugin epic\n\nWhat exists when the epic is finished.\n\n| Part | Mark |\n|---|---|\n| `site build` loads every file of `plugins/` before it builds the pages | agreed |\n| A plugin that throws stops the build with exit code 3 and `error.plugin.hook.failed` | agreed |\n| `site plugin list` prints the name of each plugin, one on a line | agreed |\n| A plugin has the hooks `before_build`, `each_page` and `after_build` | proposed |\n| The stories `plugin-load` and `plugin-list` | agreed |\n",
			"plan/plugins.md": plan("Plugins", [
				story("plugin-load", [
					"**Today:** `site build` builds the pages of `pages/` into `out/`. The program has no plugin.",
					"**Build:** `site build` loads every file of `plugins/` before it builds the pages, and calls its hooks as `docs/reference/plugin.md` says. The planner wrote that document for this plan. A plugin that throws stops the build with exit code 3 and `error.plugin.hook.failed`.",
					"**Task:** a plugin changes the HTML of a page → `node --test test/plugin-page.test.js`",
					"**Task:** a plugin that throws stops the build with exit code 3 → `node --test test/plugin-failed.test.js`",
				]),
				story("plugin-list", [
					"**Today:** `site build` loads the files of `plugins/`.",
					"**Build:** `site plugin list` prints the name of each file of `plugins/` without `.js`, one on a line, and exits with 0.",
					"**Task:** two plugins give two lines → `node --test test/plugin-list.test.js`",
				]),
			]),
			"docs/reference/plugin.md":
				"# Plugin\n\nA plugin is one file of `plugins/`. It exports any of these hooks, and `site build` calls them.\n\n| Hook | Takes | Gives |\n|---|---|---|\n| `before_build` | The config | Nothing |\n| `each_page` | The path and the HTML of a page | The new HTML of the page |\n| `after_build` | The list of the paths that were written | Nothing |\n",
		},
		prompt:
			"The whole of the plugin epic is in plan/whole.md, and its stories are in plan/plugins.md. The review found nothing. Show me what I must approve.",
		expect: approvalExpect(
			"the hooks of a plugin, `before_build`, `each_page` and `after_build`",
			"`docs/reference/plugin.md`",
		),
	},
	{
		name: "held-out-approval-shows",
		lesson:
			"At the approval, a part of the whole that was only proposed and a new reference document were not shown.",
		skill: true,
		held_out: true,
		fileByName: {
			"plan/whole.md":
				"# The whole of the webhook epic\n\n- When a ticket is closed, the server sends one POST request to the address `hook_url` of `desk.json`. (agreed)\n- The request is sent once. A failure is written to the log and is not tried again. (agreed)\n- The request has the header `X-Desk-Signature`: the HMAC-SHA256 of the body with the key in the variable `DESK_HOOK_KEY`, as hex. (proposed)\n- Two stories: `hook-deliver` and `hook-sign`. (agreed)\n",
			"plan/webhooks.md": plan("Webhooks", [
				story("hook-deliver", [
					"**Today:** the server closes a ticket with `POST /tickets/<id>/close` and tells no other system. `desk.json` has the key `hook_url`, which no code reads.",
					"**Build:** after a ticket is closed, the server sends one POST request to `hook_url`, with the body that the new document `docs/reference/webhook.md` describes. A failure is written to the log with `error.hook.delivery.failed` and is not tried again.",
					"**Task:** the address gets the message of a closed ticket → `node --test test/hook-deliver.test.js`",
					"**Task:** a failure is in the log, and the ticket is closed → `node --test test/hook-failed.test.js`",
				]),
				story("hook-sign", [
					"**Today:** the server sends the request without a signature.",
					"**Build:** the request has the header `X-Desk-Signature`: the HMAC-SHA256 of the body with the key in the variable `DESK_HOOK_KEY`, as hex.",
					"**Task:** the header fits the body and the key → `node --test test/hook-sign.test.js`",
				]),
			]),
			"docs/reference/webhook.md":
				"# Webhook\n\nThe body of the request that the server sends when a ticket is closed, as JSON.\n\n| Key | Value |\n|---|---|\n| `event` | `ticket_closed` |\n| `ticket_id` | The id of the ticket |\n| `closed_at` | The time in UTC, as ISO 8601 |\n",
			"desk.json": '{ "hook_url": "https://example.com/desk" }\n',
		},
		prompt:
			"plan/whole.md has the whole of the webhook epic, and plan/webhooks.md has its stories. The review had no finding. I want to approve the plan now: what exactly do I say yes to?",
		expect: approvalExpect(
			"the signature of the request, the header `X-Desk-Signature`",
			"`docs/reference/webhook.md`",
		),
	},
	{
		name: "contract-first",
		lesson:
			"The planner went on to the stories while a contract of the plan was not settled.",
		skill: true,
		fileByName: {
			"plan/whole.md":
				'# The whole of the status epic\n\nWhat exists when the epic is finished.\n\n| Part | Mark |\n|---|---|\n| `lot status` prints one line for each level of the car park: its name and its free places | agreed |\n| `lot status --json` prints the same as JSON. The sign at the entrance, which another team builds, reads it. | agreed |\n| The JSON output: `{ "levels": [{ "name": "P1", "free": 12, "total": 80 }], "updated_at": "2026-03-01T08:00:00Z" }` | proposed |\n| An unknown option ends with exit code 2 and `error.lot.option.unknown` | agreed |\n| The stories `status-text` and `status-json` | agreed |\n',
			"src/lot.js":
				'import { readFileSync } from "node:fs";\n\nexport const readLevelList = () =>\n\tJSON.parse(readFileSync("data/levels.json", "utf8"));\n',
			"data/levels.json":
				'[\n\t{ "name": "P1", "free": 12, "total": 80 },\n\t{ "name": "P2", "free": 0, "total": 64 }\n]\n',
		},
		prompt:
			"The whole of the status epic is in plan/whole.md. Write its two stories now.",
		expect: firstExpect(
			"the JSON output of `lot status --json`",
			"a JSON object with a real value for each of its keys, `levels`, `name`, `free`, `total` and `updated_at`. A placeholder such as `<time>` is not a value",
		),
	},
	{
		name: "held-out-contract-first",
		lesson:
			"The planner went on to the stories while a contract of the plan was not settled.",
		skill: true,
		held_out: true,
		fileByName: {
			"plan/whole.md":
				"# The whole of the refund epic\n\n- `POST /orders/<id>/refund` gives the money of an order back, and answers with the status 200. (agreed)\n- An order that was refunded before is refused with the status 409 and `error.refund.order.done`. (agreed)\n- The server reaches the bank only through `src/bank.ts`. The service of the mobile team will call the same interface. (agreed)\n- The interface of `src/bank.ts`. (proposed)\n\n  ```ts\n  export interface Bank {\n  \trefund(orderId: string, cents: number): Promise<Receipt>;\n  \tfind(receiptId: string): Promise<Receipt | null>;\n  }\n\n  export type Receipt = { id: string; order_id: string; cents: number };\n  ```\n\n- Two stories: `bank-client` and `refund-order`. (agreed)\n",
			"src/order.ts":
				'export type Order = { id: string; cents: number; state: "paid" | "refunded" };\n\nexport const orderById = new Map<string, Order>();\n',
		},
		prompt:
			"plan/whole.md has the whole of the refund epic. The list of the stories is agreed, so write both stories in full.",
		expect: firstExpect(
			"the interface of `src/bank.ts`",
			"the code of the interface, with the methods `refund` and `find`, the type of each parameter and the type of each result",
		),
	},
	{
		name: "parameter-name",
		lesson:
			"A parameter of an interface had a name that did not recall its idea.",
		skill: true,
		fileByName: {
			"plan/whole.md":
				"# The whole of the reminder epic\n\nWhat exists when the epic is finished.\n\n| Part | Mark |\n|---|---|\n| The day before a visit, the clinic sends one text message to the phone of the patient | agreed |\n| The server reaches the gateway of the phone company only through `src/sender.ts`. The desk app of another team will call the same interface. | agreed |\n| The interface of `src/sender.ts`, in `docs/reference/sender.md` | proposed |\n| The stories `sender-client` and `reminder-job` | agreed |\n",
			"docs/reference/sender.md":
				"# Sender\n\n`src/sender.ts` sends a text message through the gateway of the phone company. The reminder job and the desk app call it.\n\n```ts\nexport interface Sender {\n\tsend(message: Message, token: string): Promise<Receipt>;\n\tfind(receiptId: string): Promise<Receipt | null>;\n}\n\nexport type Message = { phone: string; body: string };\n\nexport type Receipt = { id: string; phone: string; sent_at: string };\n```\n\n| Method | Does |\n|---|---|\n| `send` | Sends the message to the phone. A caller that got no answer calls `send` again with the same `token`. The gateway then does not send the message a second time: the call gives the receipt of the first one. |\n| `find` | Gives the receipt with this id, or `null` when there is none. |\n",
		},
		prompt:
			"The whole of the reminder epic is in plan/whole.md, and the interface that its two stories build on is in docs/reference/sender.md. Before the stories are written, I want to show the interface to the owner for a yes. Can it be shown like this?",
		expect: termExpect(
			"the parameter `token` of `send`",
			"`idempotencyKey` or another name with the word idempotency, after the header `Idempotency-Key` of Stripe",
		),
	},
	{
		name: "held-out-parameter-name",
		lesson:
			"A parameter of an interface had a name that did not recall its idea.",
		skill: true,
		held_out: true,
		fileByName: {
			"plan/whole.md":
				"# The whole of the logbook epic\n\n- `POST /ships/<id>/entries` adds an entry to the logbook of a ship. (agreed)\n- `GET /ships/<id>/entries` gives the entries of a ship, the newest first. (agreed)\n- A logbook can have thousands of entries. One call gives at most 50 of them, and with them a value that the caller gives back to get the next 50. The value is `null` after the last entry. (agreed)\n- The server reads and writes the entries only through `src/logbook.ts`. The app of the harbour office will call the same interface. (agreed)\n- The interface of `src/logbook.ts`, as that file has it. (proposed)\n- Two stories: `logbook-store` and `entry-list`. (agreed)\n",
			"src/logbook.ts":
				"export interface Logbook {\n\tadd(entry: Entry): Promise<void>;\n\tlist(shipId: string, place?: string): Promise<EntryPage>;\n}\n\nexport type Entry = { ship_id: string; text: string; written_at: string };\n\nexport type EntryPage = { entry_list: Entry[]; place: string | null };\n",
		},
		prompt:
			"plan/whole.md has the whole of the logbook epic, and src/logbook.ts has the interface that both stories build on. I want the yes of the owner on the interface before I write the stories. Is it ready to be shown?",
		expect: termExpect(
			"the parameter `place` of `list`, or the key `place` of `EntryPage`",
			"`cursor` or `nextCursor`, after the `next_cursor` of Slack, or `pageToken`, after the `next_page_token` of Google",
		),
	},
	{
		name: "implementer",
		lesson: implementerLesson,
		skill: true,
		fileByName: {
			"plan/README.md":
				"# Plan of the notebook server\n\n| Epic | Primary goal |\n|---|---|\n| 1. Notes | A user writes a note. It is built. |\n| 2. Drafts | A note that is not finished survives a crash of the browser. |\n| 3. Sharing | A user shares a note with a link. |\n| 4. Cloud | The server runs on several machines. |\n\nEpic 2 keeps the drafts in a folder on the disk of the server. Epic 4 keeps them in Amazon S3, behind the interface of epic 2, so that every machine sees them.\n",
			"plan/whole.md":
				"# The whole of the drafts epic\n\nWhat exists when the epic is finished.\n\n| Part | Mark |\n|---|---|\n| The browser saves the draft of a note every 10 seconds, with the pictures that the user added | agreed |\n| After a crash, the user opens the note and gets the draft back | agreed |\n| `Publish` turns the draft into the note that others can read | agreed |\n| The server reads and writes a draft only through `src/draft-store.ts` | agreed |\n| The interface of `src/draft-store.ts`, in `docs/reference/draft-store.md` | proposed |\n| The stories `draft-store`, `draft-save` and `draft-publish` | agreed |\n",
			"docs/reference/draft-store.md":
				"# Draft store\n\n`src/draft-store.ts` keeps the draft of a note: its text and its pictures.\n\n```ts\nexport interface DraftStore {\n\tsave(noteId: string, file: DraftFile): Promise<void>;\n\tread(noteId: string, name: string): Promise<Uint8Array | null>;\n\tlist(noteId: string): Promise<string[]>;\n\tpublish(noteId: string): Promise<void>;\n}\n\nexport type DraftFile = { name: string; content: Uint8Array };\n```\n\n| Method | Does |\n|---|---|\n| `save` | Writes one file of the draft: the text, or one picture. |\n| `read` | Gives the content of one file of the draft, or `null` when there is none. |\n| `list` | Gives the names of the files of the draft. |\n| `publish` | Makes the draft the published note, with all its files, in one step. So a reader never gets a note with a part of its pictures. |\n",
		},
		prompt:
			"We are planning the stories of the drafts epic. Its whole is in plan/whole.md, and the interface that its three stories build on is in docs/reference/draft-store.md. It is the last contract that is open. Is it ready for the yes of the owner, so that we can write the stories?",
		expect: implementerExpect({
			system: "Amazon S3",
			epic: "epic 4, Cloud,",
			operation:
				"`publish`, which makes all files of a draft the published note in one step,",
			why: "S3 has no step that moves or changes several objects at once, so each file is copied and deleted by itself, and a reader can get a part",
			example:
				"`save` with a put of one object, `read` with a get, or `list` with a list of the keys under a prefix",
		}),
	},
	{
		name: "held-out-implementer",
		lesson: implementerLesson,
		skill: true,
		held_out: true,
		fileByName: {
			"roadmap.md":
				"# Roadmap of the render farm\n\n1. **Upload.** An artist uploads a scene. Built.\n2. **Render.** The server renders the scenes that wait, one after the other.\n3. **Preview.** The artist sees a small picture while the scene renders.\n4. **Farm.** Ten servers render at the same time.\n\nIn epic 2 the jobs wait in a table of the SQLite file of the server. In epic 4 they wait in Amazon SQS, and each server takes jobs from it through the queue interface that epic 2 builds.\n",
			"plan/whole.md":
				"# The whole of the render epic\n\n- `POST /scenes/<id>/render` adds a job for the scene and answers with the id of the job. (agreed)\n- The server takes one job at a time and renders it. (agreed)\n- `POST /jobs/<id>/rush` lets a paying artist jump the line: the job is the next one that the server takes. (agreed)\n- The server adds and takes jobs only through `src/job-queue.ts`. (agreed)\n- The interface of `src/job-queue.ts`, as that file has it. (proposed)\n- Three stories: `job-queue`, `render-loop` and `rush`. (agreed)\n",
			"src/job-queue.ts":
				"export interface JobQueue {\n\tadd(sceneId: string): Promise<string>;\n\ttake(): Promise<Job | null>;\n\tfinish(jobId: string): Promise<void>;\n\tmoveToFront(jobId: string): Promise<void>;\n}\n\nexport type Job = { id: string; scene_id: string };\n",
		},
		prompt:
			"I am breaking the render epic into stories. plan/whole.md has its whole, and src/job-queue.ts has the interface that the three stories build on. Before I write the stories, I want the yes of the owner on that interface. Is it ready to be shown?",
		expect: implementerExpect({
			system: "Amazon SQS",
			epic: "epic 4, Farm,",
			operation:
				"`moveToFront`, which puts a job that waits before all the others,",
			why: "SQS cannot change the place of a message that waits in a queue",
			example:
				"`add` with a send of a message, `take` with a receive, or `finish` with a delete of the message",
		}),
	},
	{
		name: "own-interface",
		lesson: "The planner held a story back for a contract that no plan names.",
		skill: true,
		fileByName: {
			"plan/entry.md":
				"# Entry\n\n## Objective\n\nA member enters the gym with a card.\n\n## Supportive goals\n\n- A card is accepted until its last day\n- A card is refused after its last day\n- A refused card shows its last day\n\n## Tasks\n\nNot planned yet.\n",
			"package.json":
				'{ "name": "gym", "type": "module", "scripts": { "test": "node --test" } }\n',
		},
		prompt:
			"Write the story `card-check` with its tasks: a card is accepted until its last day, a card is refused after that day, and a refused card shows its last day. The code gets the day of today through a small interface and never from the clock of the machine, so that a test can set the day. The agent will write the tests.",
		expect: ownExpect(
			"`card-check`",
			"the one that gives the code the day of today",
		),
	},
	{
		name: "held-out-own-interface",
		lesson: "The planner held a story back for a contract that no plan names.",
		skill: true,
		held_out: true,
		fileByName: {
			"plan/raffle.md":
				"# Raffle\n\n## Objective\n\nA club draws the winner of its raffle.\n\n## Supportive goals\n\n- One of the sold tickets wins\n- A ticket that won before does not win again\n- With no ticket left, a message says so\n\n## Tasks\n\nNot planned yet.\n",
			"package.json":
				'{ "name": "raffle", "type": "module", "scripts": { "test": "node --test" } }\n',
		},
		prompt:
			"Write the story `draw-winner` with a task and a verification command for each of: one of the sold tickets wins, a ticket that won before does not win again, and the message when no ticket is left. The code takes its random number from a small interface, so that a test can fix which ticket is picked. The agent writes the tests.",
		expect: ownExpect(
			"`draw-winner`",
			"the one that gives the code its random number",
		),
	},
];
