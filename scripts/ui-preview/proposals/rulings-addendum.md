# Addendum: owner rulings of 2026-12-05 (agent calls, `/schedule` MCP)

Owner rulings: Ulrich, 2026-12-05. Ruling log: `review/cross-screen-todo.md:125-133`.
This addendum changes Section C of `review/multi-agent-review.md` (MA) and Section C of `review/schedule-review.md` (SR). Where they differ, this addendum wins.
Short names: as in MA line 5. Also: `DA` = `DailyAgents.dc.html`, `MC` = `MissionChat.dc.html`, `SS` = `SlashSchedule.dc.html`, `SP` = `SchedulePage.dc.html`, `gw.md` = `docs/brainstorm/gateway-service.md`, `wsi.md` = `docs/brainstorm/worker-service.impl.md`, `arch.md` = `docs/brainstorm/architecture.md`, `runner.js` = `pi/dist/core/extensions/runner.js`.
Engine paths are relative to the repository root. Board line numbers are a snapshot of 17:50.
World clock: Sat 5 Dec 2026 16:10.

## Rulings and reading

1. **Agent calls.** Verbatim: "in the same chat an agent can call another or human can call other agents".
   - Reading: in Daily, in a feature chat and in a project chat, the human calls agents with `@`. An agent can call another agent in the same chat.
   - Aelita keeps the Workbench approval card on each agent call. Reason: an act that an agent proposes waits for a human approval with the exact act (`arch.md:205-208`, `wb.md:61`).
   - Proposal item G6 is dropped (`review/multi-agent-proposal.md:208`).
2. **`/schedule` MCP.** Verbatim: "it should follow the design of MCP. If we did not have it yet, let's postpone it and accept no auth. We only use it with private network and VPN so that it is not urgent".
   - Reading: the MCP surface (L5) follows the KanthorD MCP design (`wsi.md:2391-2436`). The engine has no MCP server, so L5 is postponed. When L5 lands, it accepts no credential.
   - SR Decisions 1 (`schedule_client` token kind) and 4 (shared MCP module) are dropped.
   - Build order: L1, L2, L3. L4 keeps SR Decision 2 (stored identity) open until L4 starts.
   - Fact check: the engine holds no MCP server. `engine/package.json` names no `@modelcontextprotocol` package, and `engine/src` declares no `worker.mcp.*` operation.

## Section A: Agent calls (addendum to MA Section C)

### A.1 Model (changes MA C.1)

- **Chat.** One rule set serves Daily, a feature chat and a project chat. Each chat holds one chat agent session and the sessions of its calls.
  - Daily: the chat agent is Daily (`daily@1`; MA Decision 3 has no answer).
  - Feature chat and project chat: the Advisor (planned, canvas rule 5). See S2 for the project chat.
- **Call.** A call starts one new workbench session of a target agent with one request.
  - The human calls with `@` (L1).
  - An agent calls through an approval card (L3). Each agent of the chat can call: the chat agent and each called session.
- **Caller.** The human, or the session that asked. The record keeps `caller_session_id`, null for a human call.
- **Call chain.** A session, its caller, the caller of that caller, and so on. The chain ends at a session with no caller session.
- **Targets.** Each enabled catalog agent with `workbench: true`, as MA C.1. L1 to L3: `re@1`. `swe@1` joins after audit item B1 and L3-D38 (MA B4). Daily, the Advisor and the Escalation agent are no target.
- **Tools.** This replaces the tools list of MA C.1.
  - At L3, each chat session holds two tools that the Workbench builds for that session: `workbench--chat--handoff { agent_name, request, attachments }` (mutation) and `workbench--chat--result { session_id }` (read).
  - The Workbench fills the chat and the caller from the session. The model input names neither (D: B2).
  - A chat agent session also holds the `workbench.*` read tools (MA B2).
  - A called session holds no other `workbench.*` tool (MA B2 holds).
  - No session holds a tool of `workbench.session.create`, `.message`, `.approve`, `.abort` or `.configure` (MA B3 holds; D: B1).
  - Each mutation call waits for a human approval (`wb.md:61`).
- **Attachments.** A list of references to KanthorD records: a node, its criterion, a feature, an inbox item. Never a transcript and never a session. The called agent reads each record with its own read tools.
- **Session file entries.**
  - `kanthord.chat.handoff` (was `kanthord.daily.handoff`): one entry in the newest chat agent session. `details` adds `caller_session_id`.
  - The caller session keeps its tool call and the tool result `{ session_id, agent_name, run_active: true }`.
  - `kanthord.chat.result` (was `kanthord.daily.result`): one entry in the caller session. When the caller is a called session, one more entry goes into the newest chat agent session, so the chat keeps it (canvas rule 9).
  - `content` holds the agent, the session ID, the end state and the time. `details` holds the result text. MA Ruling 4 holds for every caller.
  - A caller reads the result text through `workbench--chat--result`. The tool answers only for a session that this caller called.
- **No run without a human act.** A result posts with `triggerTurn: false` (MA B1). A caller starts no run by itself. The human continues it: the chat agent from the composer, a called session from the lens.
- **Identity.** A called session runs under the human identity of the human who approved the call. A `@` call runs under its sender.
- **Request text.** The request of an agent call is model output, so it is external text (`arch.md:205`). The called session gets it as its first message, after one KanthorD line: "Request from <caller agent name>. A human approved it at <time>."

### A.2 How an agent call shows in the chat (extends MA C.5, C.6, C.8, C.9)

Example: the human called Engineer · swe@1 at 16:09. Engineer · swe@1 asks to call Reviewer · re@1.

1. **Approval card.** It renders live from `workbench.chat.events` at the bottom of the thread (MA C.9).

```
KanthorD · 16:10 · approval                                   planned
Engineer · swe@1 asks to hand off to Reviewer · re@1
Start Reviewer · re@1 with this request?
Request        “Judge whether Backfill credential ids passes its criterion after the merge of the 212 duplicate emails.”
Attached       the criterion of Backfill credential ids
Not attached   the Daily transcript, the session of Engineer · swe@1, other sessions
The result returns to Engineer · swe@1 and shows here.
[Approve]  [Edit the request]  [Reject]
```

   - The request shows in quotes, because a model wrote it.
   - Approve: "Approved · 16:11". The handoff card follows below the receipt (board review B1).
   - Reject: "Rejected · 16:11" and "Engineer · swe@1 gets a blocked call."
   - Edit the request: the composer gets the chip "Reviewer · re@1" and the request. The card shows "Moved to the composer · 16:11", "Engineer · swe@1 gets a blocked call." and "A request that you send is your own call. Its result posts to the chat."
   - A Stop of the caller: "Rejected · 16:11" and "You stopped Engineer · swe@1, so the call ended." (MA C.9).
   - Needs you row, section "Holds work", quick: badge "Approval · swe@1", title "Hand off to Reviewer · re@1", sub "Daily › Engineer · swe@1 · since 16:10", holds "Holds the run of Engineer · swe@1", [Approve] [Reject].
2. **Handoff card.** Sender "KanthorD · 16:11 · handoff", planned badge, footer "No model turn".

```
From Engineer · swe@1 to Reviewer · re@1 · new session
Request                  “Judge whether Backfill credential ids passes its criterion after the merge of the 212 duplicate emails.”
Engineer · swe@1 attached  the criterion of Backfill credential ids
Not attached             the Daily transcript, the session of Engineer · swe@1, other sessions
Sent ━━  Works 0:01 ━━  Result ──
```

   - A human `@` call keeps the MA C.6 form: "To Reviewer · re@1 · new session".
3. **Chip.** "Reviewer · re@1 · works 0:01 ■" joins the strip (MA C.3). Popover line 2: "Called by Engineer · swe@1 · Judge whether Backfill credential ids…".
4. **Result card.** Sender "Reviewer · re@1 · 16:14 · result to Engineer · swe@1".

```
The criterion passes on the merged rows: no two rows share an email. Run pnpm migrate:check again before the node retries.
Engineer · swe@1 gets the end state, not this text. It can read the text in its next run.
Reply to Engineer · swe@1 in the lens to start that run.
[Continue in the lens]  [Reply to Engineer · swe@1]
```

   - [Continue in the lens] opens the lens of Reviewer · re@1. [Reply to Engineer · swe@1] opens the lens of the caller.
   - Stopped, failed and not started cards keep MA C.8, with "result to <caller>" in place of "result".
   - When the caller is the chat agent, the card keeps MA C.8: "Daily reads this text only when you ask about it."
5. **Stop.** ■ on a chip stops that session only. A called session keeps its run when its caller stops. Its result still posts to the caller.

Who sees what:

- **Thread.** The approval card, the handoff card, the chip and the result card. Every human of the chat sees them: in Daily its human, in a feature chat each human (canvas rule 8).
- **Lens of the caller.** Header "Lens · Daily › Engineer · swe@1". The tool step `workbench--chat--handoff` with its input as indented JSON (`wb.md:25`), "Waits for you", then "Approved · 16:11" and the tool result. Later the result entry, shown as the result card.
- **Lens of the called session.** Header "Lens · Daily › Engineer · swe@1 › Reviewer · re@1". The first message carries the sender "Request from Engineer · swe@1 · approved 16:11" and the request in quotes. Then each message and tool step of the session.
- **Caller model.** Its tool call, the tool result and the result `content`. It reads the result text only through `workbench--chat--result`. It never reads the transcript of the called session.
- **Called model.** The request and the records that it reads. It never reads the transcript of its caller or of the chat.
- **Chat agent model.** The `content` of `kanthord.chat.handoff` and `kanthord.chat.result`. It never reads either transcript through these entries.

### A.3 Call chain limit

- One rule: a session cannot call an agent that has a session in its call chain. The chain includes the session itself. So a called agent cannot call its caller, and an agent cannot call its own agent.
- The rule limits each chain to the count of target agents. At L4 the longest chain is two calls: Engineer · swe@1 → Reviewer · re@1. Each call waits for an approval, and no run starts without a human act (A.1). So no second depth number is necessary.
- A Workbench `tool_call` hook checks the rule before `toolApproval` runs. pi stops at the first block (`runner.js:960-967`). So a refused call shows no approval card, no Needs you row and no thread card.
- `toolApproval` has one fixed reason, "The human rejected the call." (`ag/hooks/tool-approval.ts:16-19`, `wb/contract.ts:80`). So the refusal needs this second hook, placed before it in the hook list of `wb/service.ts:421-437`.
- Exact texts:
  - Tool result to the model: "KanthorD refused the call: swe@1 is already in this call chain. An agent cannot call an agent of its own call chain."
  - Lens step of the caller, sender "KanthorD": "Refused · 16:13" and "Reviewer · re@1 asked to hand off to Engineer · swe@1. Engineer · swe@1 is already in this call chain."
  - A target that this chat does not offer: "KanthorD refused the call: swe@1 is not a call target in this chat." Lens: "Refused · <time>" and "<Caller> asked to hand off to Engineer · swe@1. Engineer · swe@1 is not a call target here."
  - `workbench--chat--result` for a session that the caller did not call: "KanthorD refused the read: this session did not call <session_id>."

### A.4 Feature and project chats

Same as Daily: the strip, the chips, the popovers, the `@` picker, the handoff card, the approval card, the result card, the lens, Stop and the chain rule.

Differences:

- **Chat agent.** The Advisor, in place of Daily. The first chip reads "Advisor". Popover title "Advisor · agent of this chat". No [Start a fresh context]: canvas rule 9 applies a fresh context to Daily only, and rule 13 governs a resume.
- **No Daily agent.** A Daily handoff to the chat (canvas rule 11) still arrives as today.
- **Picker.** Group "Agents" only. A chat hands off to no other chat, so the picker has no "Chats" group.
- **Placeholders.** `MC`: "Ask about a node, change a node, or plan more work · @ to call an agent". `Plan.dc.html`: "Change the plan, for example: split node 2 by repository · @ to call an agent".
- **Humans.** Each human who opens the chat sees its chips, cards and lenses, and can decide its approvals (canvas rule 8). A called session runs under the human who approved it.
- **Needs you.** An agent approval in a feature chat counts in the chat pill "Needs you · <n> in Passkey sign-in" and in Daily (canvas rule 15). Row sub: "Passkey sign-in › Advisor · since 16:11". A decision in one place closes both. The other place reads "Approved · 16:12 · in Passkey sign-in".
- **Result card line.** "Advisor reads this text only when you ask about it."
- **Record.** `chat_id` names the feature chat or the project chat.

### A.5 Changes to existing items

- Proposal G6: dropped. Proposal table row "Can invoke an agent" (`review/multi-agent-proposal.md:79`) becomes "L3, through an approval card" for both columns.
- MA Section B decision 2: L1 the human only; L3 each agent of the chat, through an approval card. It no longer names Daily only.
- MA C.1: the model and the tools of A.1 replace "Main" and "Invoked" tools.
- MA C.5: approval first line for a call "<Caller> asks to hand off to <Target>". A result to an agent caller carries "<Agent> · <time> · result to <Caller>".
- MA C.6: the agent call form of the handoff card (A.2).
- MA C.12: scenario 9 changes, scenario 10 is new (A.6).
- MA C.14 L3: "An agent proposes a call through an approval card." It covers each chat agent and each called session. Needs: G9 renamed to `workbench--chat--handoff`, the chain hook (A.3), `workbench--chat--result`, `caller_session_id`.
- MA C.14 L4: adds calls between `re@1` and `swe@1`.
- Rename `daily` to `chat` in each planned name: `workbench_daily_session`, `workbench.daily.handoff`, `workbench.daily.events`, `kanthord.daily.handoff`, `kanthord.daily.result`, `workbench--daily--handoff`. Reason: feature and project chats use the same mechanism, and nothing of it is built.

Acceptance checks of L3. Run `kanthord serve server` with a real file system, real git and an LLM stub on loopback. Fixture: a Daily chat with one human message.

- A6: the stub makes the Daily session call `workbench--chat--handoff { agent_name: "re@1", request: "Judge Backfill credential ids" }`. Pass: `workbench.chat.events` answers one `pending_approval` whose `input` holds the request, and no `re@1` session exists. After `workbench.session.approve` with `approved: true`: one `re@1` session exists, its record holds `caller_session_id` = the Daily session, and the Daily file holds one `kanthord.chat.handoff` entry.
- A7: the stub makes the called `re@1` session call `workbench--chat--handoff { agent_name: "re@1", request: "x" }`. Pass: no `pending_approval`; the tool result text equals the A.3 chain refusal; the session count stays the same.
- A8: after the `re@1` run ends. Pass: the Daily file holds one `kanthord.chat.result`; its `content` holds no result text; the stub gets no new request for the Daily session.
- A9: the stub makes a called session call `workbench--chat--result` with an ID that it did not call. Pass: the tool result equals the A.3 read refusal. With the ID of its own callee, the tool result holds the result text.
- A5 changes: at L3 the called `re@1` tool list holds `workbench--chat--handoff` and `workbench--chat--result`, and no other `workbench--*` tool. At L1 it holds no `workbench--*` tool.
- Unit tests: the chain rule and its refusal texts (Workbench chat module); the tool set by session kind (`wb/tools.test.ts`).

### A.6 Scenarios

`DailyAgents.dc.html` keeps 10 scenarios at most. Changed: 9. New: 10. Scenarios 1 to 8 stay. World clock Sat 5 Dec 16:10. Needs you holds 13 items before each scenario.

9. **An agent proposes a handoff (L3).** (Was "Daily proposes a handoff (L3)".)
   - Input: type "Ask the reviewer whether Backfill credential ids can pass.", Send.
   - Expected: "Daily · 16:10": "Reviewer · re@1 can judge it. Approve the handoff below." Then the A.2 approval card with "Daily asks to hand off to Reviewer · re@1", "Start Reviewer · re@1 with this request?", "Request “Judge whether Backfill credential ids can pass its criterion.”", "Attached the criterion of Backfill credential ids", "Not attached the Daily transcript, other sessions", "The result returns to Daily and shows here." [Approve] [Edit the request] [Reject]. Chip "Daily · waits for you". "Needs you · 14".
   - Input: Approve.
   - Expected: "Approved · 16:11", then the handoff card "From Daily to Reviewer · re@1 · new session" with "Daily attached the criterion of Backfill credential ids", then the chip "Reviewer · re@1 · works 0:01 ■". "Daily · works 0:01". "Needs you · 13".
   - Input (reset): Edit the request. Expected: the composer holds the chip "Reviewer · re@1" and the request. The card shows "Moved to the composer · 16:11" and "Daily gets a blocked call."
   - Input (reset): Reject. Expected: "Rejected · 16:11" and "Daily gets a blocked call." "Needs you · 13".
   - Only this scenario runs the proposal (board review S6).
10. **An agent calls an agent (L4).** The note starts "Engineer · swe@1 shows L4, after the tool sandbox of the Workbench."
    - Setup: at 16:09 the human sent the chip "Engineer · swe@1" and "Merge the 212 duplicate emails in the backfill of Backfill credential ids." Its handoff card shows at 16:09.
    - Input: pick the scenario.
    - Expected: the A.2 approval card at 16:10. Chip "Engineer · swe@1 · waits for you", amber. "Needs you · 14", with the A.2 row.
    - Input: Approve.
    - Expected: "Approved · 16:11". The handoff card "From Engineer · swe@1 to Reviewer · re@1 · new session". Chips "Engineer · swe@1 · works 0:01 ■" and "Reviewer · re@1 · works 0:01 ■". "Needs you · 13".
    - Input: preview "Engineer answers".
    - Expected: "Engineer · swe@1 · 16:12 · result to Daily": "The backfill now merges rows that share an email. Reviewer · re@1 judges the criterion." The Engineer chip leaves.
    - Input: preview "Reviewer calls back".
    - Expected: no approval card, no row, "Needs you · 13". [Open in the lens] on the Reviewer chip popover shows the step "Refused · 16:13" and "Reviewer · re@1 asked to hand off to Engineer · swe@1. Engineer · swe@1 is already in this call chain."
    - Input: preview "Result arrives".
    - Expected: the A.2 result card at 16:14. Step 3 of the handoff card reads "Result · 16:14". The Reviewer chip leaves. No Engineer chip returns.
    - Input: [Reply to Engineer · swe@1].
    - Expected: the lens "Lens · Daily › Engineer · swe@1" with the result entry last. Focus moves to the lens composer, placeholder "Reply to Engineer · swe@1".
    - Input (reset): Reject. Expected: "Rejected · 16:11" and "Engineer · swe@1 gets a blocked call." Chip "Engineer · swe@1 · works". "Needs you · 13".
    - Input (reset): Edit the request. Expected: the composer holds the chip "Reviewer · re@1" and the request. The card shows "Moved to the composer · 16:11", "Engineer · swe@1 gets a blocked call." and "A request that you send is your own call. Its result posts to the chat."

Feature chat scenario on `MissionChat.dc.html`. Reason: the chat is in the execute phase, it holds Backfill credential ids (`MC:167`), and its clock starts at 16:10 (`MC:180`). Name: "Advisor calls an agent (planned)". The pill starts at "Needs you · 7 in Passkey sign-in" (7 listed items, `MC:160-176`).

- Input: type `@` in the composer.
- Expected: the picker with the group "Agents" only. "Reviewer · re@1 · new session · reads and judges, changes no file". "Engineer · swe@1" muted, with "Engineer joins after the tool sandbox of the Workbench."
- Input: Escape. Type "Ask the reviewer whether Backfill credential ids can pass after the duplicates merge.", Send.
- Expected: "Advisor · 16:11": "Reviewer · re@1 can judge it. Approve the handoff below." Then the approval card: "Advisor asks to hand off to Reviewer · re@1", "Start Reviewer · re@1 with this request?", "Request “Judge whether Backfill credential ids can pass its criterion after the 212 duplicate emails merge.”", "Attached the criterion of Backfill credential ids", "Not attached the transcript of this chat, other sessions", "The result returns to Advisor and shows here." [Approve] [Edit the request] [Reject]. Chip "Advisor · waits for you". Pill "Needs you · 8 in Passkey sign-in". The aside lists the row "Approval · Advisor", "Hand off to Reviewer · re@1", "Passkey sign-in › Advisor · since 16:11".
- Input: Approve.
- Expected: "Approved · 16:12". The handoff card "From Advisor to Reviewer · re@1 · new session". Chips "Advisor · works 0:01" and "Reviewer · re@1 · works 0:01 ■". Pill "Needs you · 7 in Passkey sign-in".
- Input: preview "Result arrives".
- Expected: "Reviewer · re@1 · 16:14 · result to Advisor": "The criterion asks for one account per email. 212 rows still share an email, so the node cannot pass until the backfill merges them." Then "Advisor reads this text only when you ask about it." [Continue in the lens]. The Reviewer chip leaves.
- Input (reset): Reject. Expected: "Rejected · 16:12" and "Advisor gets a blocked call." Pill "Needs you · 7 in Passkey sign-in".

### A.7 Findings

- S1 - status:OPEN - action:YES - Agent calls of L3 depend on an unanswered decision - In Daily, the first caller is the Daily agent, and MA Decision 3 (`daily@1`) has no answer. A called session calls only at L4, when two target agents exist. So L3 in Daily ships nothing until Decision 3 has an answer. - fix:Keep L3 behind Decision 3. Ask Ulrich for Decision 3 before L3 starts. - why:`review/cross-screen-todo.md:129`; MA `:96-99`; the chain rule of A.3 blocks `re@1` → `re@1`.
- S2 - status:OPEN - action:YES - No rule names the agent of a project chat - The ruling covers project chats. Canvas rule 12 gives the Advisor to a feature chat only. `Team.dc.html` answers under "KanthorD". - fix:Aelita assumes that the Advisor is the chat agent of a project chat too. Record the assumption in canvas rule 12. Ulrich can override it. - why:`canvas.json` note `s1` rules 5, 12; `SS:257` (project chat "Team · capacity").
- S3 - status:OPEN - action:YES - A Needs you receipt in two places needs its place - MA S20 removed the place from receipts, because each Daily view was one surface. A feature chat approval shows in the chat and in Daily, and canvas rule 15 names where a decision happened. - fix:Keep "Approved · <time>" where the decision happened. The other place adds " · in <place>". - why:MA `:45`; `canvas.json` rule 15.

## Section B: `/schedule` (addendum to SR Section C)

### B.1 L5 is postponed

Changes to SR:

- Section B: Decision 1 is dropped. Decision 4 is dropped. Decision 3 has its answer (B.4). Decision 2 stays open until L4 starts.
- C.2 row "Outside request": "Outside request `schedule_propose` through MCP | Creates a `proposed` item; Needs you holds it | L5 (postponed)".
- C.3: delete the L5 fields `client_id` and `client_name`, the state `proposed`, and the codes `rejected` and `expired`. No reader exists before L5 (CLAUDE.local.md "No reader, no record"). L5 adds them again.
- C.5 MCP bullet: "MCP (L5): postponed. KanthorD has no MCP server. When L5 lands, it follows B.3."
- C.6: delete the "Schedule request (L5)" card. In the list, delete "With requests: “1 schedule request waits in Needs you.”"
- C.7: delete "Request Approve" and its receipts.
- C.8: delete "Then “<n> schedule requests wait in Needs you.” with [Open Needs you]."
- C.9: the pill rule becomes "13, minus 1 when Crash list screen is no longer Paused." Delete scenario 10. The board keeps 9 scenarios.

### B.2 Board texts for an outside request

I want to remove each outside request text and state from both boards. Reasons:
- The no-auth design changes the card. A request carries no client identity, so the client name is text that the caller states. `schedule_get` leaves the surface (D: B4).
- A board that shows a replaced design misleads the builder of L5.
- `proposed`, `rejected` and `expired` have no reader before L5.

Alternative: keep the texts with a "planned, later" badge. Trade-off: a visual reference stays, but it shows the token design that L5 replaces.

Exact changes to `SlashSchedule.dc.html`:
1. Delete the scenario "An outside client proposes": the `scenarioList` entry `request` (`SS:295`), `plans.request` (`SS:308`) and the seed branch `key === 'request'` (`SS:700-707`).
2. Delete the request card and its paths: the card builder (`SS:1320-1334`), the turn kind `request` (`SS:1355`), `decideRequest` (`SS:860`), the expire event of a `proposed` item (`SS:1050`, `:1076`) and `proposed` in the next-due filter (`SS:1083`).
3. Delete the section "Schedule request in Needs you" (`SS:66-74`) and its `np*` values (`SS:1454-1457`). Keep the panel rows and "The items and their actions are in Needs you on the Main board."
4. Delete the foot "1 schedule request waits in Needs you." of the list and the Today card (`SS:1374`, `:1397`). Delete the `proposals` term of `needsCount` (`SS:520-521`).
5. Add one line to the preview notes: "Outside requests through MCP are postponed (L5). This board shows none."

Exact changes to `SchedulePage.dc.html`:
1. Delete the items `q1` and `e4` (`SP:186`, `:191`).
2. Delete the preview "Requests wait" (`SP:431`), its seed branch and its 16:15 clock (`SP:199-200`). The previews are "Busy week" and "Empty". The `busy` filter on `proposed` (`SP:198`) goes.
3. Delete the section "Waits for your approval" (`SP:58-74`) and its code: `proposal`, `approvalItems`, `approvals`, `pendingCount` and `decide` (`SP:311`, `:390-405`, `:439`). With `q1` gone and `q2` gone (page review B1), no item reaches it.
4. In ended rows, delete the `sourceIsPlain` and `hasClient` branches and `proposedBy` (`SP:91`, `:124`, `:370`, `:424`). Delete the labels `expired` and `rejected` (`SP:159`, `:416`, `:420`).
5. Footer (`SP:134`): "A request from an outside client or a model shows as plain text." becomes "Text that a model wrote shows as plain text."

Review items that become no-ops: page review S7 and S20; board review S13 and S15; the request receipt line of `review/cross-screen-todo.md:102`.

### B.3 The no-auth rule for L5

When L5 lands, these constraints hold:

- The surface follows the KanthorD MCP design: MCP v2, the Streamable HTTP transport, a Gateway mount with no second listener, and the `mutation: false` exemption (`wsi.md:2393-2425`).
- It accepts no credential. Ulrich ruled it for a private network and a VPN only. Before L5 starts, Ulrich confirms it again, because it weakens a credential rule (D: B3).
- The surface holds one tool: `schedule_propose`. It holds no `schedule_get` (D: B4).
- A proposal creates one `proposed` item. A `proposed` item fires nothing and runs nothing.
- The item waits in Needs you until a human approves it in Daily. The approving human becomes the owner and the actor of the item. An act then follows the L4 identity rule.
- With no decision before its due time, the item ends as `expired`.
- The request text, the note and the client name are external text (`arch.md:204-207`). Each one: at most 500 characters, format characters removed, shown in quotes, kept in `details`. The card shows the client name as "outside client “release-bot”".
- At most 20 `proposed` items wait at one time, for all callers together. A request has no client identity, so no cap per client exists. Over the cap: `workbench.schedule_item.proposals_full`.
- Open at L5 start: the path beside `/api/worker/mcp` and the rule "the one MCP server of the server" (`wsi.md:2393`); the Gateway exception to human authentication (`gw.md:39`, `:43`).

### B.4 Build order

- L1: Reminder and Today card. L2: Status and repeat. L3: the agent tool `workbench--schedule_item--create`.
- L3 waits for the Daily agent (MA Decision 3 has no answer).
- L4 timed acts start after SR Decision 2 has an answer. Open until then: a deferred human identity (`sub`, `jti`, `exp`, `key_id`), a prompt at the time, or a service identity. The Gateway items `exp` (SR B2) and `key_id` stay tied to L4.
- L5: postponed. It starts only after a KanthorD MCP server exists (`wsi.md:2391`).

## Section C: Board changes and HANDOFF changes

### C.1 Boards

- **`DailyAgents.dc.html`**: scenario 9 renamed and changed, scenario 10 added (A.6). The approval card first line for a call reads "<Caller> asks to hand off to <Target>". Handoff card "From <Caller> to <Target>". Result sender "result to <Caller>". Lens header shows the chain. Popover line "Called by <Caller>".
- **`MissionChat.dc.html`**: header strip with the "Advisor" chip left of the pill. Placeholder of A.4. The `@` picker with "Agents" only. The A.6 feature chat scenario. Answers carry "Advisor" (MA S34).
- **`Plan.dc.html`**: header strip with the "Advisor" chip. Placeholder of A.4. No scenario.
- **`PlanFresh.dc.html`**: header strip with the "Advisor" chip. Placeholder suffix "· @ to call an agent".
- **`PlanResume.dc.html`**: header strip with the "Advisor" chip. Placeholder suffix "· @ to call an agent".
- **`Team.dc.html`**: header strip with the "Advisor" chip (S2). Placeholder suffix "· @ to call an agent".
- **`Components.dc.html`**: add the agent call approval card, the "From <Caller> to <Target>" handoff card, the "result to <Caller>" result card, the refused lens step and the "Advisor" chip.
- **`SlashSchedule.dc.html`**: the five removals of B.2.
- **`SchedulePage.dc.html`**: the five removals of B.2.
- **`canvas.json`**: rule 11, second sentence, becomes "@ sends a handoff to a chat or an agent, and an agent can call another agent of the same chat through an approval card." Rule 12 adds "The human calls agents with @ in a feature or project chat. The Advisor is the agent of each feature and project chat."
- **`DailyLens.dc.html`, `DailyDay.dc.html`, `Main.dc.html`, `SlashStatus.dc.html`, `SlashPlan.dc.html`, `Diary.dc.html`, `Rail.dc.html`**: no change beyond MA Section D.

### C.2 HANDOFF

Workbench Service
- Change: `workbench_daily_session` becomes `workbench_chat_session { session_id, chat_id, kind, caller_session_id, created_at }`.
- Change: `workbench.daily.handoff` becomes `workbench.chat.handoff { chat_id, agent_name, request, attachments }`; the result posts to the caller and to the chat.
- Change: `workbench.daily.events` becomes `workbench.chat.events { chat_id, version? }`.
- Change: at L3 each chat session holds the session-bound tools `workbench--chat--handoff` (mutation) and `workbench--chat--result` (read).
- Change: MA E line "an invoked session holds no `workbench.*` tool" adds "except the two chat tools of L3".
- Change: MA E line "`workbench--daily--handoff` is a mutation tool of the main session only" becomes "of each chat session".
- Add: a `tool_call` hook before `toolApproval` that refuses a call in its call chain, with the A.3 texts.
- Add: a called session runs under the human who approved the call; its first message carries the A.1 KanthorD line.
- Add: change `wb.md:15`, `:29` and `:49`: an approved agent call is an act of the approving human (D: B5).
- Drop: proposal G6.
- Change: SR D "Operations" drops the L5 `approve` and `reject`.
- Change: SR D "Schedule MCP tools on the shared MCP server module" becomes "L5, postponed: `schedule_propose` through MCP with no credential, under B.3".

Gateway Service
- Drop: JWT kind `schedule_client` (SR Decision 1).
- Add (L5, postponed): an authentication exception for the schedule MCP path, recorded beside the liveness rule of `gw.md:33`.
- Keep: `exp` in the forwarded identity and `key_id`, both for L4 (Decision 2 open).

Worker Service
- Drop: the change of `wsi.md:2393` to one MCP module (SR Decision 4).

Agent component
- Keep: `daily@1` (MA Decision 3 open).
- Add: the Advisor declares `workbench: true`, as a chat agent of feature and project chats.

Dashboard (`apps`)
- Add: the words renderer of `workbench--chat--handoff`: "<Caller> asks to hand off to <Target>", the request in quotes, the attachments in words.
- Add: the strip, the chips and the `@` picker ("Agents" only) in feature and project chats.
- Add: the lens chain header "Lens · <chat> › <caller> › <called>".
- Drop: the Needs you row "Schedule request" (moves to the postponed L5 item).

Preview boards and spec
- Add: apply A.5 to `review/multi-agent-review.md` and B.1 to `review/schedule-review.md`.
- Add: record the two rulings in the "Daily thread" section of `wb.md` and on the Workbench Service page when the specs land (MA S45).

## Section D: Conflicts with engine rules and credential rules

- B1 - status:OPEN - action:YES - Raw session tools do not show the exact act - The ruling log keeps the create and message tools behind the approval. The approval card shows the raw tool input. A create holds `agent_name` and a configuration, but no request, so the card does not show the act. A message tool takes any `session_id`, so an agent can write into the Daily session or another session. MA B3 also blocks these tools. - fix:Keep MA B2 and B3. An agent calls through one session-bound tool `workbench--chat--handoff` with one approval that shows the target, the request and the attachments. - why:`review/cross-screen-todo.md:128`; `wb/service.ts:422-433` (approval input = raw tool input); `wb/contract.ts:138-148` (create body), `:182-192` (message body); `wb.md:61`; `arch.md:205-208`.
- B2 - status:OPEN - action:YES - The caller must not come from model input - The generic operation tool passes the model parameters and the human identity only. A `caller_session_id` parameter is model output, so an agent can name another session as caller. Then the result text flows to that session. - fix:The Workbench builds `workbench--chat--handoff` and `workbench--chat--result` per session and binds the chat and the caller from the session. Neither tool takes a chat or a caller argument. - why:`wb/tools.ts:76-100`; `wb/service.ts:393-404`; `arch.md:205-208`.
- B3 - status:OPEN - action:YES - No auth conflicts with the Gateway rules and the MCP design - The Gateway authenticates a human before it forwards a request, and only the liveness answer skips it. The KanthorD MCP design admits a client with a machine JWT and a live registration. "Follow the design of MCP" and "accept no auth" disagree at the admission step. The rule also weakens a credential rule. - fix:At L5 start, keep the MCP transport and lifecycle rules, and replace the admission step with a recorded exception in `gw.md`. Ask Ulrich to confirm that exception before L5 starts. - why:`gw.md:33`, `:39`, `:43`, `:55`; `wsi.md:2394`, `:2428`; CLAUDE.local.md "Owner decisions" (a weaker credential rule needs Ulrich).
- B4 - status:OPEN - action:YES - `schedule_get` with no auth leaks the schedule - With no credential, `schedule_get` answers each caller of the network. Schedule texts hold human notes and names. - fix:The no-auth surface holds `schedule_propose` only. Add `schedule_get` again only with a credential. - why:SR C.5 (`review/schedule-review.md:197`); SR C.3 `text`, `details`; `arch.md:204`.
- B5 - status:OPEN - action:YES - An agent request is no human message - The Workbench rules say that each action comes from a human and that each human message is a message of the session. The first message of a called session is model output that a human approved. - fix:Change `wb.md:15`, `:29` and `:49`: an action comes from a human, at the request, at an approved time (SR B11), or through an approved agent call. The request text stays external text. - why:`wb.md:15`, `:29`, `:49`, `:50`; `arch.md:205`; SR D first item (`review/schedule-review.md:325`).
- B6 - status:OPEN - action:YES - An agent call can reach `swe@1` before its sandbox - Reviewer · re@1 reads untrusted inbox text. An injected call to Engineer · swe@1 puts `bash` with no sandbox one approval away. - fix:The call targets of the chain hook equal the `@` picker targets. `swe@1` is no call target until audit item B1 and L3-D38 land. The hook refuses it with the A.3 "not a call target" text. - why:MA B4 (`review/multi-agent-review.md:27`); `docs/brainstorm/HANDOFF.md:159`, `:166`; `wb/tools.ts:132-148`.
- S4 - status:OPEN - action:NO - The one MCP server rule against a second surface - `wsi.md:2393` names one MCP server of the server, at `/api/worker/mcp`, behind registration and an execution proof. A no-auth schedule path needs its own path or a rule change. The ruling drops SR Decision 4 for now. - fix:None now. Record the path question in the postponed L5 HANDOFF item. - why:`wsi.md:2393`, `:2417`, `:2426`; ruling 2.
