# Proposal: Daily with several agents

Owner request (Ulrich, 2026-12-05): Daily runs one main agent, and the human invokes other agents too. The single "Context N%" line and its popover do not fit.
Ruling log: `review/cross-screen-todo.md:107-111`.

Paths are relative to the repository root unless they name a board.
Short names: `wb.md` = `docs/brainstorm/workbench-service.md`. `wb/` = `engine/src/workbench/`. `ag/` = `engine/src/agent/`. `pi/` = `engine/node_modules/@earendil-works/pi-coding-agent/` (1.1.0). Boards are under `scratchpad/kd-ui/project/`. Spec = `review/slash-review.md` "Final spec". Schedule spec = `review/schedule-review.md` Section C.
World clock: Sat 5 Dec 2026 16:10.

## 0. Facts that the design rests on

| Fact | Evidence |
|---|---|
| A workbench session belongs to one agent and to no project. | `wb.md:30-31`; `wb/contract.ts:70-77` (`agent_name` per session) |
| A pi `AgentSession` owns one conversation, one model, one tool set and one compaction state. | `pi/docs/sdk.md:28` |
| pi ships no sub-agents. The sub-agent example spawns a separate `pi` process with `--no-session`. | `pi/README.md:19`; `pi/examples/extensions/subagent/README.md:7`, `index.ts:300`; `docs/brainstorm/HANDOFF.md:241` |
| The Workbench holds many open sessions at once, each with its own agent and run. | `wb/service.ts:223` (`sessions` map), `:331-464` (`openAgent` per session) |
| A session holds one run at a time. A second message answers 409 `workbench.session.run_active`. | `wb.md:70`; `engine/docs/cli/workbench.md:36`; `wb/service.ts:585-593` |
| The Workbench opens `swe@1` and `re@1` only. `env@1` has no workbench. | `engine/docs/cli/workbench.md:9`; `ag/declarations.ts:15-51` |
| `swe@1` is the software engineer. `re@1` is the reviewer, and it changes no file. | `engine/static/prompt/role/swe@1.md:3`; `engine/static/prompt/role/re@1.md:3-6`; `ag/catalog.ts:88-110` (`re@1` has no edit, write or bash) |
| No catalog entry, page or CLI names a Daily agent, an Advisor or an Escalation agent. Only canvas rule 5 names the last two, as planned. | `ag/declarations.ts:15-45`; `grep -rn "Advisor\|Escalation" docs/brainstorm` finds nothing; `canvas.json` note s1 rule 5 |
| Each session takes one configuration: provider, model, effort. No fallback chain applies in the Workbench. | `wb/contract.ts:31-35`; `wb/service.ts:252-268` |
| A mutation tool runs only after the human approves the call. A rejected call reaches the agent as a blocked call. | `wb.md:61-63`; `wb/service.ts:421-436`; `ag/hooks/tool-approval.ts` |
| Pending approvals live in memory per session. Abort and close reject them. | `wb/service.ts:158`, `:466-488`, `:507-508`, `:699` |
| `workbench.session.list` answers `run_active` and the first `pending_approval` of each session. | `wb/contract.ts:58-68`; `wb/service.ts:557-574` |
| Every `human` unary operation is a tool of a workbench session. That includes `workbench.session.create` and `workbench.session.message`, both mutations. | `wb/tools.ts:53-61`; `wb/contract.ts:107-119`, `:138-151`, `:182-198`; `engine/src/apps/server/index.ts:1396` |
| `workbench.session.create` takes no parent and no thread. | `wb/contract.ts:143-149` |
| pi gives `getContextUsage()` per session, with `tokens: null` right after a compaction. | `pi/dist/core/agent-session.d.ts:874`; `pi/dist/core/extensions/types.d.ts:197-200` |
| pi gives `isCompacting` and `abort()` per session. | `pi/dist/core/agent-session.d.ts:458`, `:635` |
| `pi.sendMessage` posts a custom message. During a run, `deliverAs: "nextTurn"` queues it. `details` never reaches the model. | `pi/dist/core/extensions/types.d.ts:1234-1237`; `pi/docs/message-types.md:235` |
| A new pi session can name its parent file. | `pi/docs/session-format.md:72-75` |
| Today all sessions of one agent share one working directory. L3-D38 gives each new `swe@1` session its own directory at the rebase. | `wb/sessions.ts:31-44`; `docs/brainstorm/HANDOFF.md:166` |

## 1. Interpretations

"Invoke other agents in Daily" has five plausible meanings.

1. **Inline voice.** The human mentions an agent, and it answers in the Daily session. pi changes the model of one session (`pi/dist/core/agent-session.d.ts:644`), but the system prompt and the context stay one. The invoked agent reads the whole Daily transcript, and only one run exists. Two agents cannot work at once.
2. **Delegation to a session.** The human invokes an agent with a request. KanthorD starts a workbench session of that agent with its own context. The agent works and returns a result to Daily. Several sessions run at once.
3. **Handoff to a feature chat.** The `@chat` handoff of canvas rule 11 exists today on DailyLens. The chat works in its own context and returns a result (`DailyLens.dc.html:49-80`).
4. **pi sub-agent tool.** The main agent spawns child `pi` processes inside its own run. The child has no session file, no Workbench approval and no KanthorD credential release (`pi/examples/extensions/subagent/index.ts:300`). It builds a second agent mechanism beside the Workbench.
5. **Agents that act by themselves.** The Escalation agent writes a suggestion on a blocked node (`Main.dc.html:192`). Nobody invokes it from Daily.

**Recommendation: meaning 2, as a second target of the meaning 3 protocol.**
- `@` sends a handoff to a chat or to an agent. One protocol, one card, one result card, one lens.
- A chat target is a feature chat that exists. An agent target starts a new workbench session, or continues one of today.
- The lens opens an agent session beside Daily, the same way it opens a chat. Daily keeps only the result card and the lens summary.
- Meaning 1 fails the parallel need and shares one context. Meaning 4 breaks the rule "pi gives a mechanism: build no second one", because the Workbench session is the KanthorD agent session. Meaning 5 stays a Needs you suggestion.

## 2. The model

### 2.1 One agent in Daily

One agent in Daily is one workbench session.
- **pi session.** One session file and one `AgentSession`, opened by the Workbench (`wb/service.ts:331-464`).
- **Context.** Its own window. pi compacts it by itself near the window (`pi/docs/compaction.md:29-35`).
- **Configuration.** Its own provider, model and effort (`wb.md:33`). A handoff uses the default configuration of the agent enablement.
- **Tools.** The built-in tools of its declaration, plus one tool per `human` operation (`wb.md:57-60`).
- **Approvals.** Each mutation call waits for the human. The approval names its session (`wb/contract.ts:213-225`).
- **Run.** One run at a time per session. Runs of different sessions run at once.

### 2.2 The Daily thread

The Daily thread is the view of one human over a set of workbench sessions.
- **Main session.** The session of the Daily agent. A fresh context starts a new main session with a parent link (review S23 of `daily-context-review.md:37`). The chain of main sessions is the Daily chat of canvas rule 9.
- **Invoked sessions.** Each session that an `@agent` handoff started from Daily. Its messages stay in its own session. Daily shows its handoff card, its approval cards and its result card.
- KanthorD posts each card of an invoked session into the newest main session. The session file of the main agent therefore keeps every card, as rule 9 requires.

### 2.3 Main agent and invoked agents

| | Main agent | Invoked agent |
|---|---|---|
| Visible name | Daily | `<Role> · <agent name>`: "Reviewer · re@1", "Engineer · swe@1" |
| Catalog name | `daily@1` (planned, gap G1) | `re@1`, `swe@1` (built) |
| Session | One per fresh context, chained by parent | One per handoff; a lens reply continues it |
| Receives | Every human message without `@` | The handoff request, then lens replies |
| Commands (`/`) | Yes (Spec B5) | No |
| Fresh context | Yes, from its popover | No. A new handoff starts a new session. |
| Can invoke an agent | L3 only, through an approval card | Never (gap G6) |

### 2.4 Who can be invoked

- Each catalog agent with `workbench: true` and an enabled enablement (`ag/declarations.ts:12`, `:47-51`; `engine/docs/cli/agent.md:34-41`). Today: `re@1` and `swe@1`.
- An agent with no enabled enablement shows in the picker as muted, with "Not enabled · Open the agent page". This follows the New Session dialog (`wb.md:41-42`).
- The Advisor is reached through `/plan` and a feature chat (canvas rule 12). It is no `@` target in Daily.
- The Escalation agent is no `@` target. Its suggestion stays on the Needs you row.
- Every authenticated human can invoke every enabled agent. The sessions belong to that human's Daily thread.

### 2.5 Trust

- A result card holds model output. KanthorD shows it to the human and labels it with the agent name.
- The result posts into the main session with `pi.sendMessage`. `content` holds only the agent name, the session ID, the end state, the time and counts. `details` holds the result text (Spec S10, `pi/docs/message-types.md:235`).
- The Daily agent reads the result text only through `workbench--session--get`, and only when the human asks. The text is data, and it widens no tool.
- Each act that any agent proposes waits for an approval card that shows the exact act in words.
- An agent that proposes a handoff (L3) proposes an act. Its approval card shows the target agent, the exact request and each attachment.

## 3. The surface

### 3.1 Invoke an agent

- **Mention.** `@` opens the picker. Groups in this order: "Agents", "Today's sessions", "Chats". At most 8 rows.
  - Agents: "Reviewer · re@1 · new session · reads and judges, changes no file". "Engineer · swe@1 · new session · works in its own directory".
  - Today's sessions: "Reviewer · re@1 · Passkey API review · ended 15:40". A pick continues that session.
  - Chats: the rows of DailyLens today.
- **Send.** `@Reviewer · re@1 <request>` posts the handoff card. It runs with no model turn of Daily.
- **No command.** No `/agent` command. `@` already holds the target, and a second syntax splits one act.
- **No picker button in L1.** The `@` row of the composer placeholder states it: "Message Daily · / for commands · @ to hand off to a chat or an agent".

Handoff card (sender "KanthorD · 16:10 · handoff", no model turn):

```
To Reviewer · re@1 · new session
Request        Check the criterion of "Backfill credential ids" against the duplicate email rule.
Daily attached nothing
Not attached   the Daily transcript, other sessions
Sent ━━  Works ━━  Result ──
```

- L1 attaches nothing. The agent reads KanthorD state with its own read tools.
- A refused start ends the card with "Not started · 16:10. The configuration of re@1 is refused. Open the agent page." (`engine/docs/cli/workbench.md:38`).

### 3.2 Which agent wrote each message

- Model output carries the visible agent name as its sender: "Daily · 16:10", "Reviewer · re@1 · 16:12 · result to Daily".
- A card with no model turn carries "KanthorD" and the footer "No model turn". This keeps the rule of the command boards (`SlashStatus.dc.html:902`, `SlashSchedule.dc.html:1222`).
- An approval card carries the asker: "Engineer · swe@1 asks · 16:10".
- Each invoked agent gets one fixed accent dot beside its name, from a list of four. The name stays the identity, and the dot only helps the eye.

### 3.3 The agent strip (replaces "Context N%")

Place: the right side of the Daily header, left of "Needs you · 13". It replaces the "Context 38%" button.

```
[● Daily]  [● Reviewer · re@1  works 1:40  ■]  [● Engineer · swe@1  waits for you]  Done today · 2 ▾   Needs you · 14
```

Chip rules:
- The Daily chip is always first. Then each invoked session that works, waits for the human, or failed, oldest first. At most 3 invoked chips, then "+<n>".
- A chip shows the agent name and one state word. No number of context, tokens or cost.
- States: no word for idle; "works <m:ss>"; "waits for you"; "compacts"; "stopped"; "failed". Amber only for "waits for you" and "failed".
- "works" chips carry a Stop button (■). It calls `workbench.session.abort` for that session (`wb/service.ts:692-704`).
- "Done today · <n>" lists the invoked sessions of today that ended. A row opens the session in the lens.
- A session that ended leaves the chips when its result card posts.

Agent popover (one per chip; it replaces the Daily context popover):

```
Reviewer · re@1 · Check the criterion of "Backfill…"
Model gpt-5 · effort high
Works 1:40 · started 16:08
Context 22% of 200k tokens
Compacted 1 time · last at 16:02. Each message stays in its session.
pi compacts it by itself near 92%. No action needed.
[Stop]  [Open in the lens]
```

- Line 1: agent name and the session name (the first words of the request). Daily shows "Daily · main agent".
- Line 2: the model and the effort of the session (`wb/contract.ts:73`). Agents of one thread can use different models, so this line matters.
- Line 3: the state, with "since 16:09" for "waits for you" and the stop or failure time.
- Lines 4-6: the context block of the DailyContext board, per session: size, "Size known after the next answer.", the compaction line (omitted at 0), the failure line, the auto line.
- Buttons: [Stop] while it works. [Open in the lens] for an invoked session. [Go to the approval] while it waits. [Start a fresh context] for Daily only, with the confirm of today.
- Noise that stays out: tokens in numbers, cost, turn count, tool count, session ID, resume command.

### 3.4 Running state

- Daily and invoked agents work at once. Each chip shows its own clock.
- The composer belongs to Daily. While Daily works, the composer shows [Stop Daily] beside Send.
- While Daily works, Send stays on for a draft that starts with `@`. A handoff touches no main run. Other drafts show "Daily answers now. Stop Daily, wait, or hand off with @."
- A Stop on a chip stops that session only. Its handoff card ends with "Stopped · 16:10". A pending approval of that session ends as "Rejected · 16:10" (`wb/service.ts:699`).
- An invoked agent that ends with an error shows "failed" and a result card "Failed · 16:10. <error code in words>." [Open in the lens].

### 3.5 Approvals from several agents

- Each pending approval of any session of the thread posts one approval card in the Daily thread. It sits under the handoff card of its session, or at the bottom for Daily.
- Card: "<Agent> asks · <time>", "Approve this act?", the act in words with its target and state, the consequence line, the reason. [Approve] [Reject]. This is the Spec approval card plus the asker line.
- Example: "Engineer · swe@1 asks · 16:10", "Snooze Issue 117 · Linh: “also handle the empty list” to Mon 7 Dec 09:00", "The item leaves Needs you until then.", [Approve] [Reject].
- Approve calls `workbench.session.approve` with that session and tool call (`wb/contract.ts:213-225`). Receipt: "Approved · 16:10". Reject: "Rejected · 16:10", and the agent gets a blocked call.
- **Needs you.** Each pending approval is one row in "Holds work", quick: badge "Approval · re@1", title = the act in words, sub "Daily › Reviewer · re@1 · Check the criterion…". It counts in "Needs you · <n>". Canvas rule 14 lists every item that waits for the human, read from the engine, and `workbench.session.list` reads it (`wb/contract.ts:67`).
- A decision in the thread, the lens or Needs you closes it in all three. The receipt names the place: "Approved · 16:10 · in Daily" (canvas rule 15 pattern).
- A server stop rejects each pending approval (`wb/service.ts:507-508`). The row leaves Needs you, and the card reads "Rejected · KanthorD stopped at <time>".

### 3.6 Slash commands

- A command runs with no model turn (Spec "Rule"). It belongs to no agent. Its card shows "KanthorD".
- Commands register only in the main session (Spec B5). The lens composer of an invoked session offers no `/` menu in L1.
- No command starts, addresses or stops an agent. `/status` targets a project, a feature or a node only.
- `/plan` posts a handoff to a new feature chat (`SlashPlan.dc.html:415`). It keeps the chat target of the same card.
- `/schedule`: a schedule item created through the L3 agent tool shows the asker on its approval card: "Daily asks" or "Reviewer · re@1 asks". The item keeps `source_chat` = the main session.
- A command card enters the main session with `pi.sendMessage` and `triggerTurn: false`. It never enters an invoked session.

### 3.7 Diary, day close and fresh context

- **Fresh context.** It applies to Daily only. The confirm adds one sentence: "Agents that work keep working. Their results post here." Invoked sessions keep their own context.
- **Day close.** No compaction at day close (Spec S7). A session that still works or waits at 23:59 stays on the strip of the next day. Its cards post on the day they arrive, marked "from Fri 4 Dec".
- **Diary entry.** "What happened" adds one line per handoff with a result: "Reviewer · re@1: <first sentence of the result> · 15:40". The line comes from the thread record and the result card (gap G1 of the diary, review S24).
- **Past day.** DailyDay shows each card with its agent sender. It shows no strip, because a past day is read only.

## 4. Engine gaps (HANDOFF lines)

### Agent component
- G1 - Add the Daily agent `daily@1` to `AGENT_DECLARATIONS` with `workbench: true` and a Role prompt. Its built-in tools are read, grep, find and ls, with no edit, write or bash. Reason: no catalog entry exists (`ag/declarations.ts:15-45`), and every Daily board needs the main agent.
- G2 - Record that the Advisor and the Escalation agent have no catalog entry. Add each declaration in the layer that builds its board. Reason: canvas rule 5 and `Main.dc.html:192` name them; `ag/declarations.ts:15-45` holds neither.

### Workbench Service
- G3 - Add the Daily thread record `workbench_daily_session { session_id, human, kind: main | invoked, created_at }`. Reason: the strip, "Today's sessions" and the diary read the sessions of one thread. `workbench.session.create` takes no thread (`wb/contract.ts:143-149`). The main chain uses pi `parentSession` (review S23), so the record holds no parent column.
- G4 - Add `workbench.daily.handoff { agent_name, request, session_id? }`. It creates or continues an invoked session with the default configuration, sends the request, and writes G3. At `agent_end` it posts the result card into the newest main session with `pi.sendMessage` (`deliverAs: "nextTurn"` during a run). Reason: the result must post when no dashboard is open, and no operation joins two sessions (`wb/service.ts:448-450`).
- G5 - Add to each `workbench.session.list` item: `context_usage`, `compacting`, `compaction_error`, `compaction_count`, `last_compaction_at`, `run_started_at`. Reason: the strip reads every session of the thread in one call. Today only `run_active` and one approval are there (`wb/contract.ts:58-68`). This extends review items S8, S25 and S26.
- G6 - An invoked session holds no tool of `workbench.session.create`, `workbench.session.message` or `workbench.daily.handoff`. Reason: today every session holds them (`wb/tools.ts:53-61`), so one agent can fan out sessions. KanthorD refuses more than pi, and depth 1 keeps the approval queue short.
- G7 - `workbench.session.list` answers every pending approval of a session, not the first. Reason: `pendingApprovalOf` returns one (`wb/service.ts:572-574`), and the map holds several (`wb/service.ts:158`). Needs you and the thread must show each one.
- G8 - Add `workbench.daily.events`, one long poll for the changes of every session of the thread. Reason: `workbench.session.events` waits on one session (`wb/contract.ts:96-101`). A thread with four agents needs four held requests, and a browser holds at most six per host on HTTP/1.1.
- G9 - At L3, a Daily proposal of a handoff is a mutation call of `workbench--daily--handoff`. The approval card renders `agent_name`, `request` and each attachment in words, not as JSON. Reason: the approval shows the exact act (`wb.md:61-63`; untrusted text ruling, `docs/brainstorm/architecture.md:205-208`).

### Footprint Service
- G10 - Extend review B8: each handoff adds one session file of the `workbench` kind, with no cleanup rule. Reason: `docs/brainstorm/footprint-service.md:53`, `:64`; G4 multiplies files per day.

Existing items that the design depends on: the per-session directory of L3-D38 (`docs/brainstorm/HANDOFF.md:166`) before two `swe@1` handoffs run at once; the diary store of review S24; the parent link of review S23; the command dispatch of Spec B5 and B6.

## 5. Board impact

### 5.1 Per board

| Board | Change |
|---|---|
| `Main.dc.html` | Header gets the agent strip with the Daily chip only. The 09:14 answer sender becomes "Daily". The placeholder names agents. The `/compact` and `/clear` chips go (Spec S2). |
| `DailyLens.dc.html` | The `@` picker gets the groups "Agents", "Today's sessions", "Chats". The handoff and result cards take an agent target. The lens opens an agent session. The header line "Daily context: 3 day summaries…" becomes the strip. The lens context bar becomes the chip of that session. |
| `DailyContext.dc.html` | Becomes the new board "Daily · agents (planned)", file `DailyAgents.dc.html`. Its seven states move into the Daily popover of scenario 1. |
| `DailyDay.dc.html` | Cards show agent senders. The summary adds the handoff lines of 3.7. No strip. |
| `Diary.dc.html` | No change in L1. The summary text carries the handoff lines. |
| `SlashStatus.dc.html` | The "Context 38%" button and popover become the strip. Cards keep "KanthorD". |
| `SlashPlan.dc.html` | The static "Context 38%" becomes the strip. The handoff card keeps its chat target. |
| `SlashSchedule.dc.html` | The context button becomes the strip. The L3 agent approval card shows the asker. |
| `SchedulePage.dc.html` | No change. Its source chat stays "Daily". |
| `DailyComponents.dc.html` | Adds: agent chip, agent popover, handoff card with an agent target, result card, approval card with asker, the sender rule. |
| `Rail.dc.html` | No change. Invoked sessions are no chats of a block. Workforce › Workbench lists them (`wb.md:40`). |

### 5.2 Findings

- B1 - status:OPEN - action:YES - One popover for one session - The board shows one "Context N%" trigger and one "Daily context" popover. A thread with several agents holds several pi sessions, each with its own window. - fix:Replace the trigger with the agent strip of 3.3 and one popover per chip. Rename the board to "Daily · agents (planned)". - why:`DailyContext.dc.html:31`, `:294`; `wb.md:31`; `pi/docs/sdk.md:28`; ruling `cross-screen-todo.md:107-111`.
- B2 - status:OPEN - action:YES - Model output under the KanthorD sender - The 09:14 answer replies to a plain-text question, so a model wrote it. It shows "KanthorD", the sender of the no-model cards. The human cannot tell model output from engine output. - fix:Show "Daily · 09:14 · status · Acme Platform". Keep "KanthorD" for the 07:00 summary and the reminder. Record the sender rule of 3.2. - why:`Main.dc.html:108-110`; `SlashStatus.dc.html:902`; `docs/brainstorm/architecture.md:205`.
- B3 - status:OPEN - action:YES - The `@` picker lists chats only - The owner invokes agents from Daily. The picker and `findChat` know only feature chats. - fix:Add the groups "Agents" and "Today's sessions" before "Chats", with the rows of 3.1. - why:`DailyLens.dc.html:98-102`, `:190-193`; owner request 2026-12-05.
- B4 - status:OPEN - action:YES - One Stop for one run - Send turns into Stop, and Stop ends "the answer". With several agents, Stop must name what it stops. - fix:Label the composer button "Stop Daily". Put a Stop on each working chip. Keep Send on for an `@` draft while Daily works. - why:`DailyContext.dc.html:118-119`; `wb/service.ts:692-704` (abort per session); `wb/contract.ts:199-211`.
- B5 - status:OPEN - action:YES - The fresh context confirm ignores working agents - The confirm names reminders and Needs you only. The human may fear that a fresh context ends a working agent. - fix:Append "Agents that work keep working. Their results post here." - why:`DailyContext.dc.html:46`; `wb/service.ts:721-757` (a new session touches no other session).
- B6 - status:OPEN - action:YES - The approval card names no asker - The Spec approval card and the Schedule spec agent approval card show the act, not the agent that asks. Two agents can ask at once. - fix:Add the first line "<Agent> asks · <time>" to both cards. - why:`review/slash-review.md:281-291`; `review/schedule-review.md:217`; `wb/contract.ts:213-225` (an approval names its session).
- B7 - status:OPEN - action:YES - Needs you has no row for an agent approval - An approval waits for the human and blocks a run. Needs you lists mission items only. - fix:Add the row kind "Approval · <agent>" in "Holds work", quick, as 3.5 states. - why:`Main.dc.html:189-226`; canvas rule 14; `wb/contract.ts:67`.
- S1 - status:OPEN - action:YES - Lens context bar duplicates the popover - The lens shows its own context bar. The chip of that session holds the same value. - fix:Show the chip of the session in the lens header, with its popover. Delete the bar. - why:`DailyLens.dc.html:119-122`.
- S2 - status:OPEN - action:YES - Static and per-board context triggers - Three boards hold their own copy of the context trigger. - fix:Import the strip from DailyComponents on each board. - why:`SlashStatus.dc.html:30-48`; `SlashPlan.dc.html:30`; `SlashSchedule.dc.html:30`.
- S3 - status:OPEN - action:YES - Canvas rules 5, 9 and 11 know one agent - Rule 9 says one Daily chat; rule 11 hands off to chats only; rule 5 omits the Daily agent and the built workbench agents. - fix:Rule 5: "The Daily agent, the Advisor and the Escalation agent are planned. Workers and the workbench agents swe@1 and re@1 are built." Rule 9: "One Daily thread per human: the Daily agent plus the agents that the human invokes. Each agent works in its own session." Rule 11: "@ sends a handoff to a chat or an agent." - why:`canvas.json` note s1 rules 5, 9, 11; `ag/declarations.ts:15-45`.
- S4 - status:OPEN - action:YES - Feature chat answers under KanthorD - A plain-text answer in the feature chat shows "KanthorD · 09:20 · answer". - fix:Show the agent of the chat, "Advisor". Hold the fix for the cross-screen pass. - why:`MissionChat.dc.html:66-69`; sender rule of 3.2.
- S5 - status:OPEN - action:YES - "claim" in the pause confirm - The Spec and the Schedule spec say "starts no new claim". "claim" is a forbidden visible term. - fix:"Acme Mobile starts no new node. Running nodes keep running." - why:`review/slash-review.md:253`; `review/schedule-review.md:206`, `:219`; owner rule on visible terms.
- S6 - status:OPEN - action:YES - Past-day compaction with no run - DailyDay still shows a compaction at 22:00. - fix:Keep review S29. The multi-agent board does not change it. - why:`DailyDay.dc.html:82`; `daily-context-review.md:43`.
- S7 - status:OPEN - action:NO - Escalation suggestion on a Needs you row - The row shows a suggestion of a planned agent and acts through a human button. - fix:None. The agent is no `@` target. - why:`Main.dc.html:192-193`; the act already waits for a human click.
- S8 - status:OPEN - action:NO - Rail lists invoked sessions - A session could show as a chat in the rail. - fix:None. - why:Rail groups chats of projects (Spec S16); Workforce › Workbench lists sessions (`wb.md:40`).

### 5.3 New board: "Daily · agents (planned)"

File `DailyAgents.dc.html`, replaces `DailyContext.dc.html` at its canvas place. World clock Sat 5 Dec 16:10. Header: "Daily · Sat 5 Dec · the orchestrator", the strip, "Needs you · 13". Diary on the right. Each card in the planned state carries the planned badge.

1. **Daily popover.**
   - Input: pick the scenario. The strip shows only "Daily". Click the chip.
   - Shows: "Daily · main agent", "Model claude-sonnet-4-5 · effort medium", "Idle", "Context 38% of 200k tokens", "Compacted 3 times · last at 15:12. Each message stays in this chat.", "pi compacts it by itself near 92%." [Start a fresh context].
   - Buttons: a preview bar holds the seven states of the old board: compaction, fresh context, ask about an old message, high usage, answering, compaction failed, compact now.
   - Result: each state gives the exact text of the old board, with review B1-S13 applied.
2. **Invoke an agent.**
   - Input: type `@re`, pick "Reviewer · re@1 · new session", type "Check the criterion of Backfill credential ids against the duplicate email rule.", Send.
   - Shows: the handoff card of 3.1 at 16:10. The chip "Reviewer · re@1 works 0:01 ■" appears.
   - Buttons: preview "Result arrives".
   - Result: the bar goes to Works, then Result. The result card "Reviewer · re@1 · 16:12 · result to Daily" reads "The criterion asks for no duplicate email. 212 rows break it. The node cannot pass until the backfill merges them." with [Continue in the lens]. The chip moves to "Done today · 3".
3. **Three agents at once.**
   - Input: pick the scenario.
   - Shows: "Daily works 0:12 ■", "Reviewer · re@1 works 1:40 ■", "Engineer · swe@1 works 0:20 ■". The composer shows [Stop Daily] and Send. The draft "Where is Passkey sign-in now?" shows "Daily answers now. Stop Daily, wait, or hand off with @."
   - Buttons: each ■; edit the draft to `@Engineer · swe@1 …`.
   - Result: an `@` draft turns Send on and posts a handoff card. Daily ■ ends the Daily answer with "Stopped · 16:10". Other chips keep working.
4. **An invoked agent asks for an approval.**
   - Input: pick the scenario.
   - Shows: chip "Engineer · swe@1 waits for you" in amber. Under its handoff card: "Engineer · swe@1 asks · 16:10", "Approve this act?", "Snooze Issue 117 · Linh: “also handle the empty list” to Mon 7 Dec 09:00", "The item leaves Needs you until then." [Approve] [Reject]. "Needs you · 14".
   - Buttons: Approve, Reject, the Needs you pill.
   - Result: Approve gives "Approved · 16:10", the chip returns to "works", "Needs you · 13". Reject gives "Rejected · 16:10" and "Engineer · swe@1 got a blocked call." The pill panel shows the row "Approval · swe@1" and closes it with "Approved · 16:10 · in Daily".
5. **Two approvals from two agents.**
   - Input: pick the scenario.
   - Shows: one card from Daily at the bottom, one card from "Reviewer · re@1" under its handoff card. Two amber chips. "Needs you · 15".
   - Buttons: [Go to the approval] in each popover; Approve or Reject on each card.
   - Result: each decision changes only its own card, chip and row. The count drops by one per decision.
6. **Stop one agent.**
   - Input: in scenario 3, click ■ on "Reviewer · re@1".
   - Shows: no confirm.
   - Result: its handoff card ends "Stopped · 16:10". The result card reads "Stopped before a result. Continue in the lens to resume." [Continue in the lens]. Daily and Engineer keep working.
7. **Lens on an agent session.**
   - Input: in scenario 2, click [Continue in the lens].
   - Shows: the lens "Lens · Daily › Reviewer · re@1" with its messages and the chip of that session in the lens header. The composer reads "Reply to Reviewer · re@1".
   - Buttons: Send, Close lens.
   - Result: a reply turns the lens chip to "works". Close lens posts "Daily · 16:14 · lens closed", "2 messages in Reviewer · re@1. The messages stay in its session."
8. **Daily proposes a handoff (L3).**
   - Input: type "Ask the reviewer whether Backfill credential ids can pass."
   - Shows: "Daily · 16:10" answer and the card "Daily asks · 16:10", "Start Reviewer · re@1 with this request?", "Request: “Judge whether Backfill credential ids can pass its criterion.”", "Attached: finding “212 duplicate emails” of Backfill credential ids". [Approve] [Edit the request] [Reject].
   - Result: Approve posts the handoff card with "Daily attached" filled. Edit puts `@Reviewer · re@1 <request>` in the composer. Reject gives "Rejected · 16:10".
9. **Fresh context while an agent works.**
   - Input: with "Reviewer · re@1 works", open the Daily popover, click [Start a fresh context].
   - Shows: the confirm with "Agents that work keep working. Their results post here." [Start fresh] [Cancel].
   - Result: the divider "Fresh context at 16:10. Daily no longer reads the messages above. They stay here." The re@1 chip stays. Its result card posts under the divider at 16:12.
10. **Compaction failed on an invoked agent.**
    - Input: pick the scenario.
    - Shows: chip "Engineer · swe@1 failed" in amber. Popover: "Context 93% of 200k tokens", "Compaction failed at 16:08. pi tries again before the next answer.", [Open in the lens]. No fresh context button.
    - Result: [Open in the lens] opens the session. A preview "Post a sample answer" compacts it: "Context compacted at 16:11" in the lens, chip back to idle.

## 6. Layers

Each layer works end to end before the next starts.

- **L1: hand off to an agent.** Needs G1, G3, G4, G6 and the per-session directory of L3-D38.
  - `@` agent rows, the handoff card, the result card, the lens on an agent session.
  - The strip with states and Stop, read from `run_active`, `pending_approval` and `error_message` of today (`wb/contract.ts:58-68`, `:87-93`).
  - Approval cards of invoked sessions in the thread and in Needs you.
  - Acceptance checks: (a) `@re@1 <request>` against an LLM stub on loopback creates one session of `re@1`, and the result card posts into the main session file with `customType: kanthord.handoff`. (b) A mutation call of the invoked agent shows one approval in `workbench.session.list`; approve runs the operation once. (c) Abort of the invoked session leaves the main run active.
- **L2: per-agent context.** Needs G5, G7 and review S23.
  - The agent popover with context, compactions and failure. The fresh context of Daily with the parent link.
- **L3: Daily proposes a handoff.** Needs G9.
  - The approval card of scenario 8, with attachments that Daily picks.
- **L4: thread scale.** Needs G8, G10 and the diary store of review S24.
  - One long poll per thread. Diary lines for handoffs. Carry of working sessions across 23:59.
- **Later.** The Advisor and the Escalation agent as catalog agents (G2). Commands in an invoked session.

## Decisions for Ulrich

Each decision changes more than one component: the Agent component, the Workbench Service and the dashboard.

1. **The model of "invoke".**
   - I want delegation to a workbench session, as a second target of the `@` handoff. Reason: pi gives one session per context, and the Workbench already runs many sessions with approvals.
   - Inline voice in the Daily session: no new record, but one context and one run, so no parallel work.
   - pi sub-agent tool inside the Daily run: parallel and hidden, but a second agent mechanism with no session file and no Workbench approval.
2. **Who starts an invoked agent.**
   - I want the human only in L1, then the Daily agent through an approval card in L3. Reason: each act of an agent waits for a human approval with the exact act.
   - Human only, forever: fewest approvals, but Daily cannot suggest delegation as an act.
   - Daily starts agents with no approval: fastest, but injected text can fan out sessions and spend tokens.
3. **The main agent.**
   - I want a new catalog agent `daily@1` with read-only built-in tools. Reason: the `swe@1` and `re@1` Roles assess or change a node, not orchestrate a day.
   - Reuse `re@1` as the Daily agent: no catalog change, but its Role prompt judges a node and contradicts orchestration.
   - Reuse `swe@1`: no catalog change, but it holds bash and write, which the orchestrator does not need.
4. **What the main agent reads of a result.**
   - I want identities, state and counts in `content`, and the result text in `details`. Daily reads the text with `workbench--session--get` on request. Reason: model output of one agent is external text for the next.
   - The full result text in `content`: Daily answers follow-ups at once, but the text of one agent steers the next turn of Daily.
5. **The record of the thread.**
   - I want `workbench_daily_session` with four columns (G3). Reason: the strip, the picker and the diary read it, and no operation joins sessions today.
   - Derive the thread from session names or the first message: no new table, but a rename or an edit breaks the join.
