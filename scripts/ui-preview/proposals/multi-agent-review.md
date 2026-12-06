# Review: Daily with several agents (multi-agent proposal)

Proposal: `review/multi-agent-proposal.md`. Owner request: Ulrich, 2026-12-05. Ruling log: `review/cross-screen-todo.md:107-111`.
Paths are relative to the repository root unless they name a board or a review file.
Short names: `wb.md` = `docs/brainstorm/workbench-service.md`. `wb/` = `engine/src/workbench/`. `ag/` = `engine/src/agent/`. `pi/` = `engine/node_modules/@earendil-works/pi-coding-agent/` (1.1.0). `core/` = `engine/node_modules/@earendil-works/pi-agent-core/`. `ai/` = `engine/node_modules/@earendil-works/pi-ai/dist/providers/data/`. Boards are under `scratchpad/kd-ui/project/`. Spec = `review/slash-review.md` "Final spec". Schedule spec = `review/schedule-review.md` Section C.
Method: Aelita read every cited line of the engine, pi, the pages, the boards and the reviews. Board line numbers are a snapshot of 17:10, so each board citation also names its text. Other builders edit the boards now, so some proposal citations drifted (S5).
World clock: Sat 5 Dec 2026 16:10.

## Section A: Findings

### Engine and pi claims

- B1 - status:OPEN - action:YES - The result card waits for the next human message - Fact row 30 and G4 post the result with `deliverAs: "nextTurn"`. pi then holds the message in memory and injects it only with the next user prompt, run or no run. It never reaches the session file before that prompt, and a server stop loses it. Daily then shows no result while the human waits. - fix:Post each Daily card through the open session of the newest main session. When its `AgentSession` is open, call `sendCustomMessage(card, { triggerTurn: false })` with no `deliverAs`. pi appends it at once when idle, or at the end of the current turn during a run. When no agent is open, call `SessionManager.appendCustomMessageEntry` on the manager of that open session. Correct fact row 30: "`deliverAs: "nextTurn"` holds the message until the next user prompt." Name the call `AgentSession.sendCustomMessage` in Workbench code; `pi.sendMessage` stays the name inside an extension command handler. - why:`pi/dist/core/agent-session.js:1792-1794` (push to `_pendingNextTurnMessages`), `:1610-1614` (injected with the next user message only), `:1810-1815` (deferred to the turn end), `:1817-1819`; `pi/dist/core/agent-session.d.ts:582-597`; `pi/dist/core/session-manager.d.ts:286`; `wb/service.ts:309-323` (one manager per open session); canvas rule 9 (the session file keeps each message).
- S1 - status:OPEN - action:YES - Fact row 26 says "unary" - The tool filter drops only `stream` operations. The `wait` operation `workbench.session.events` is a tool too. - fix:Change row 26 to "Every `human` operation that is not `stream` and holds no secret is a tool of a workbench session." - why:`wb/tools.ts:53-61`; `wb/contract.ts:233-239`.
- S2 - status:OPEN - action:YES - G7 has no case to serve - pi prepares the tool calls of one batch one at a time, and the approval hook runs inside that preparation. So one session holds at most one pending approval at a time. `pendingApprovalOf` returns the only one. - fix:Delete G7. Keep one `pending_approval` per session. - why:`core/dist/agent-loop.js:413-420` (`await prepareToolCall` in a loop); `core/README.md:111`; `pi/dist/core/agent-session.js:323-334` (`tool_call` runs in `beforeToolCall`); `ag/hooks/tool-approval.ts:14-21`; `wb/service.ts:572-574`. KanthorD tools never call `ctx.executeTool`, so no nested call runs (`wb/tools.ts:87-117`).
- S3 - status:OPEN - action:YES - Interpretation 3 says the chat handoff "exists today" - The `@chat` handoff is a planned preview. No engine operation serves it. - fix:Write "The `@chat` handoff of canvas rule 11 is planned (Spec "Handoff (planned)")." - why:`review/slash-review.md:259`; `engine/docs/cli/workbench.md:17-26` (no handoff operation).
- S4 - status:OPEN - action:YES - The picker does not follow the New Session dialog - Section 2.4 shows a muted row for an agent with no enabled enablement. The dialog offers the enabled agents only. - fix:List only enabled agents in the "Agents" group. With none: one row "No agent is enabled · Open the agents page". - why:`wb.md:41-42`.
- S5 - status:OPEN - action:YES - Board and engine citations drifted - Builders edit the boards now. Current lines: `Main.dc.html:126-128` (09:14 card, not `:108-110`); `DailyLens.dc.html:60` (handoff sender), `:92` (lens closed sender), `:107` (picker), `:129` (lens bar), `:213` (`findChat`), `:294` (mention regex); `SlashStatus.dc.html:29-31` and `:944`; `SlashPlan.dc.html:29`; `SlashSchedule.dc.html:30-32`. A server stop rejects approvals through `stop` (`wb/service.ts:846-852`), not only `:507-508`. G8 cites the schema `wb/contract.ts:96-101`; the operation is `:233-252`. - fix:Use these lines in the final spec. Cite text, not line numbers, in builder instructions. - why:`grep -n` on each board at 17:10.
- S6 - status:OPEN - action:NO - Verified claims - Rows 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 27, 28, 29, 31 and 32 hold. Interpretation 1 (`setModel`) and the subagent example (`--no-session`) hold. No page under `docs/brainstorm/` names Daily, the Advisor or the Escalation agent. - fix:None. - why:`wb.md:30-31`, `:33`, `:61-63`, `:70`; `wb/contract.ts:31-35`, `:58-77`, `:143-149`, `:213-225`; `wb/service.ts:158`, `:223`, `:252-268`, `:331-464`, `:466-488`, `:585-593`, `:692-705`; `wb/sessions.ts:31-56`; `ag/declarations.ts:15-51`; `ag/catalog.ts:88-111`; `engine/static/prompt/role/re@1.md:3-6`; `engine/docs/cli/workbench.md:9`, `:36`; `pi/docs/sdk.md:28`; `pi/README.md:19`; `pi/examples/extensions/subagent/index.ts:300`; `pi/dist/core/agent-session.d.ts:458`, `:635`, `:644`, `:874`; `pi/dist/core/extensions/types.d.ts:197-202`; `pi/docs/session-format.md:72-75`; `docs/brainstorm/HANDOFF.md:166`, `:241`; `grep -rl Daily docs/brainstorm` finds nothing.

### Model

- S7 - status:OPEN - action:NO - Delegation to a workbench session fits the owner request - "A main agent, and I can invoke other agents too" needs separate contexts and parallel runs. pi gives one context per `AgentSession` and ships no sub-agents. The Workbench already runs many sessions, each with its own approvals. A feature chat is an agent session bound to a feature, and an agent target is a session bound to nothing. So one `@` protocol serves both targets. - fix:None. Keep meaning 2 as the second target of the `@` handoff. - why:`pi/docs/sdk.md:28`; `pi/README.md:19`; `wb/service.ts:223`, `:331-464`; canvas rules 11 and 12.
- S8 - status:OPEN - action:YES - The human sees the work of an invoked agent only as a state summary - The DailyLens result card shows chat state, and the cross-screen ruling keeps chat text out of Daily. A human who invokes an agent wants its answer. The proposal also posts a "lens closed" card that has no write path. - fix:Inline in Daily: the handoff card shows the live state and its clock, and the result card shows the final answer of the run under the agent sender. The lens is the work view: every message and tool step of the session, live. A lens reply calls `workbench.session.message` and posts no Daily card. The result card shows the live line "Continued in the lens · <n> messages · last <time>" from the session entries. Feature chat result cards keep the state summary. - why:`DailyLens.dc.html:289` (result text = chat state); `review/cross-screen-plan.md:36`; `wb.md:24-25`; `wb/contract.ts:182-198`; no operation posts a card into another session (`wb/service.ts:448-451`).
- B2 - status:OPEN - action:YES - An invoked agent reads every session - The handoff card says "Not attached: the Daily transcript, other sessions". But each invoked session holds `workbench--session--list`, `workbench--session--get` and `workbench--session--events`. Read tools run with no approval, so the agent reads the Daily transcript and every other session. - fix:An invoked session holds no tool of a `workbench.*` operation. The main session holds the `workbench.*` read tools only. - why:`wb/tools.ts:53-61`; `wb/service.ts:394-404`; `wb.md:62`; `wb/contract.ts:122-137`, `:153-168`, `:233-252`.
- B3 - status:OPEN - action:YES - A session can approve the call of another session - G6 removes create, message and handoff only. Each session keeps `workbench--session--approve`, `--abort` and `--configure`. An agent can ask to approve a pending call of another agent. Its approval card then shows a tool call ID, not the act. In L1 the main session also holds create and message, so Daily can start sessions before L3. - fix:No Daily thread session holds a tool of a `workbench.*` mutation. At L3 the main session gets `workbench--daily--handoff` only (G9). Add a HANDOFF item for the plain Workbench: no session holds `workbench--session--approve`. - why:`wb/tools.ts:53-61`; `wb/contract.ts:199-232`; `wb/service.ts:490-505`; `wb.md:61-63`; `docs/brainstorm/architecture.md:205-208` (model output is external text).
- B4 - status:OPEN - action:YES - `swe@1` one `@` away while its `bash` has no sandbox - The prompt injection audit item B1 states that Workbench `bash` runs with no OS sandbox and no place guard. One comment can make the model send `kanthord.yaml` with `curl`. Daily reads inbox items of untrusted accounts. Two `swe@1` sessions also share one directory until L3-D38. - fix:L1 offers `re@1` only. `swe@1` joins the picker after audit item B1 (bash approval and tool sandbox) and L3-D38 land. The board shows `swe@1` with the note "Engineer joins after the tool sandbox of the Workbench." - why:`docs/brainstorm/HANDOFF.md:159`, `:166`, `:168`; `wb/tools.ts:132-148`; `wb/sessions.ts:31-44`; `ag/catalog.ts:88-100`; credential rules stay at their strength or stricter.
- S9 - status:OPEN - action:YES - `daily@1` needs no built-in tool - G1 gives Daily read, grep, find and ls. Daily reads KanthorD state through operation tools. Its workbench directory holds no project file. Workbench file tools have no place guard today. - fix:`daily@1` declares no built-in tool. Its tools are the `human` operation tools of B2 and B3. - why:`wb.md:37`, `:48`, `:58`; `docs/brainstorm/HANDOFF.md:159-160`; `wb/tools.ts:121-131` (an empty allowlist is valid).
- S10 - status:OPEN - action:YES - G4 posts at `agent_end` - `agent_end` sets a flag only. The run error is known after `prompt` settles. A stop and a failure need their end state on the card. - fix:Post the result card in the `settle` step of the run, with the end state `completed`, `stopped` or `failed`. - why:`wb/service.ts:448-451`, `:663-667`, `:677-683`.

### Surface

- B5 - status:OPEN - action:YES - Every card of an invoked session enters the Daily model context - Section 2.2 posts each card of an invoked session into the main session. pi sends the `content` of a custom message to the model as user text. Approval state lives in memory, so a stored card goes stale after a stop. An append-only file also cannot place a card "under the handoff card". - fix:The main session file gets two card kinds only: `kanthord.daily.handoff` and `kanthord.daily.result`. Approval cards render live from `workbench.daily.events`, at the bottom of the thread in time order. A past day renders the receipt from the tool call and tool result entries of the session that asked. While a session waits, its handoff card shows "Waits for you" and [Go to the approval]. - why:`pi/docs/message-types.md:235`; `wb/service.ts:158`, `:466-488`; `pi/docs/session-format.md` (entries append only); proposal section 3.5 line 1.
- B6 - status:OPEN - action:YES - The model windows on the board are false - pi lists `gpt-5` with a 400k window and `claude-sonnet-4-5` with a 1M window. "Context 22% of 200k tokens" for `gpt-5` and "near 92%" for `claude-sonnet-4-5` are false. - fix:Daily: `claude-opus-4-5` (200k, threshold 92%). Reviewer: `gpt-5` (400k, threshold 96%). Engineer: `claude-opus-4-5` (200k, 92%). Compute each threshold per session: round((window − 16384) / window × 100). - why:`ai/openai.json` key `chat:gpt-5` (`contextWindow` 400000); `ai/anthropic.json` keys `claude-sonnet-4-5` (1000000) and `claude-opus-4-5` (200000); `pi/docs/compaction.md:29-35`; `review/daily-context-review.md:24` (S13).
- B7 - status:OPEN - action:YES - Chip states contradict the chip exit rule - The states list "stopped" and "failed". The rule also says that a session leaves the strip when its result card posts, and a stop or a failure posts that card. Scenario 10 shows "failed" for a compaction failure, but pi retries and the run continues. - fix:Chip states: none (idle), "works <m:ss>", "waits for you", "compacts". The result card carries "Stopped" and "Failed". A compaction failure shows in the popover only. - why:proposal section 3.3 chip rules, section 3.4, scenario 10; `pi/docs/compaction.md:37`, `:98`.
- S11 - status:OPEN - action:YES - Proposal B1: one popover for one session - Adopt. - fix:Replace the "Context N%" trigger with the agent strip and one popover per chip. Rename the board "Daily · agents (planned)". - why:`DailyContext.dc.html:31-33`, `:294`; `wb.md:31`; `pi/docs/sdk.md:28`.
- S12 - status:OPEN - action:YES - Proposal B2: model output under the KanthorD sender - Adopt. The 09:14 card answers the plain-text question "Where is Passkey sign-in now?". - fix:Sender "Daily · 09:14 · feature status · Acme Platform › Passkey sign-in". Keep "KanthorD" on the 07:00 summary, the 08:05 schedule card and the 09:00 reminder. - why:`Main.dc.html:126-128`; Spec "Rule" (plain text keeps each question that needs judgment).
- S13 - status:OPEN - action:YES - Proposal B3: the picker lists chats only; plus two extra paths - Adopt the "Agents" group. "Today's sessions" in the picker and "Done today" on the strip are second paths to a session that the result card already opens. - fix:Picker groups: "Agents", then "Chats". Delete "Today's sessions" and "Done today". The strip shows each thread session that works, waits or compacts, whatever its day. - why:`DailyLens.dc.html:107` (picker), `:213` (`findChat`); CLAUDE.local.md "No reader, no record".
- S14 - status:OPEN - action:YES - Proposal B4: Stop names its target; two Stops for Daily - Adopt [Stop Daily] and a Stop per working invoked chip. Scenario 3 also puts ■ on the Daily chip. - fix:The Daily chip has no ■. The composer keeps [Stop Daily]. - why:`wb.md:28`; `wb/service.ts:692-705`; proposal scenario 3.
- S15 - status:OPEN - action:YES - Proposal B5: the fresh context confirm ignores working agents - Adopt with the R9 base text. The extra sentences matter only while an invoked session works or waits. - fix:Base: "Daily starts a new session and no longer reads the messages above. They stay here. Your schedule and Needs you stay." While an invoked session works or waits, add "Agents that work keep working. Their results post here." - why:`DailyContext.dc.html:46`; `review/cross-screen-plan.md:22` (R9); `wb/service.ts:721-756` (a create touches no other session).
- S16 - status:OPEN - action:YES - Proposal B6: the approval card names no asker - Adopt. The engine renders the card, and an agent asks. DailyDay already uses the KanthorD approval sender. - fix:Sender "KanthorD · <time> · approval". First line "<Agent> asks". On SlashSchedule, the agent approval footer becomes "Held from a Daily turn until you decide", and the reject line becomes "Daily gets a blocked call." - why:`DailyDay.dc.html:81` ("KanthorD · 10:21 · approval"); `SlashSchedule.dc.html:1307` (agent approval card); `review/slash-review.md:281-291`; `wb/contract.ts:213-225`.
- S17 - status:OPEN - action:YES - Proposal B7: Needs you has no agent approval row - Adopt. The holds column names dependents, so the row needs its own holds text. - fix:Row in "Holds work", quick: badge "Approval · <agent>", title = the act in words, sub "Daily › <Agent> · since <time>", holds "Holds the run of <Agent>", acts [Approve] [Reject]. - why:canvas rule 14; `review/needs-you-review.md:112`, `:164-165`; `wb/contract.ts:67`.
- S18 - status:OPEN - action:YES - The typed mention collides with "@" in agent names - The picker writes `@Reviewer · re@1 `. The board regex `/@([^@]*)$/` then matches `@1 …` and opens the picker again. - fix:A pick inserts an atomic mention chip "Reviewer · re@1" at the start of the draft. Backspace at the draft start removes it. A draft that starts with "@" and holds no chip answers "No agent or chat has that name. Type @ and pick one from the list." - why:`DailyLens.dc.html:294` (`/@([^@]*)$/`), `:229` (fallback text).
- S19 - status:OPEN - action:YES - Cards with no model turn carry the Daily sender - Proposal scenario 7 posts "Daily · 16:14 · lens closed". The boards show "Daily · handoff" and "Daily · lens closed" for cards that no model wrote. - fix:Use "KanthorD" and the footer "No model turn" on each such card. - why:`DailyLens.dc.html:60` ("Daily · handoff"), `:92` ("Daily · lens closed"); `SlashPlan.dc.html:440` ("Daily · handoff"), `:477` ("Daily · lens closed"); `DailyDay.dc.html:60` ("Daily · 08:31 · handoff"); `SlashStatus.dc.html:944` ("No model turn · read from KanthorD").
- S20 - status:OPEN - action:YES - The receipt names a place that no record keeps - "Approved · 16:10 · in Daily" follows canvas rule 15, but the thread, the lens and Needs you are all Daily views. `workbench.session.approve` takes no place. - fix:Receipts "Approved · <time>" and "Rejected · <time>". - why:`wb/contract.ts:221-224`; canvas rule 15 (feature chat and Daily, two surfaces).
- S21 - status:OPEN - action:YES - A second decision of one approval has no text - Two tabs, or a Stop, can end the call first. Approve then answers 404 `workbench.session.approval_not_found`. - fix:The card shows "Ended · <time>" and "This approval no longer waits." - why:`wb/service.ts:490-505`; `engine/docs/cli/workbench.md:35`.
- S22 - status:OPEN - action:YES - The popover shows "pi" and an impossible time - The popover says "pi compacts it by itself near 92%". The DailyContext board says "Daily compacts by itself". It also shows "Compacted 1 time · last at 16:02" for a session that started at 16:08. - fix:Use "<Agent> compacts by itself near <p>%." Omit the compaction line for a new session. - why:`DailyContext.dc.html:300` (`autoLine`); `review/daily-context-review.md:16` (S5); proposal section 3.3.
- S23 - status:OPEN - action:YES - Two sessions of one agent show one label - Two handoffs to `re@1` give two chips "Reviewer · re@1". - fix:A second open session of one agent adds its order: "Reviewer · re@1 · 2". The popover line 2 shows the session name. - why:`wb/service.ts:223` (many sessions per agent); proposal section 3.3.
- S24 - status:OPEN - action:YES - A typed command in the lens reaches the model - The lens sends with `expandPromptTemplates: false`, and pi sends an unknown `/foo` to the model. - fix:The lens composer refuses a draft that starts with "/": "Commands run in the Daily composer." - why:`wb/service.ts:678`; `review/slash-review.md:122` (B5).
- S25 - status:OPEN - action:YES - The diary copies model output - The diary line holds "<first sentence of the result>". Daily reads the diary, so the text of one agent steers Daily. Decision 4 forbids exactly that. - fix:Diary line: "<Agent>: <request, first 8 words> · <end state> <time>". The request is human text. - why:`docs/brainstorm/architecture.md:205-206`; proposal decision 4; `review/daily-context-review.md:38` (S24).

### Decisions

- S26 - status:OPEN - action:YES - Decisions 4 and 5 are not for Ulrich - Each one changes the Workbench Service only, with no breaking change. Decision 4 keeps the trust rule stricter. - fix:Record them as Aelita rulings in Section B. Keep decisions 1, 2 and 3 for Ulrich: each one changes the Agent component, the Workbench Service and the dashboard. - why:`CLAUDE.local.md` "Owner decisions".
- S27 - status:OPEN - action:YES - Decision 3 recommends read tools - The recommendation gives `daily@1` file tools that no reader needs. - fix:Recommend `daily@1` with no built-in tool (S9). - why:`wb.md:58`; `docs/brainstorm/HANDOFF.md:159`.

### Scenarios

- S28 - status:OPEN - action:YES - Ten scenarios hold overlaps and miss failure paths - Scenario 6 (Stop) is a button of scenario 3. Scenarios 4 and 5 test one card. Scenario 10 tests a popover line. No scenario shows a refused start, a failed run or a server stop. - fix:Merge 3 and 6. Merge 4 and 5. Fold 10 into a new "Agent popover" scenario. Add "Start refused and run failed". Keep 1, 2, 7, 8 and 9. Final count: 9 (Section C.12). - why:proposal section 5.3; `engine/docs/cli/workbench.md:36-42` (refusals); `wb/service.ts:679-683` (run error), `:846-852` (stop).

### Board impact

- S29 - status:OPEN - action:YES - DailyComponents is a wrapper - `DailyComponents.dc.html` imports `Components.dc.html` with `scope="daily"`. Builder B owns that file in the cross-screen pass. - fix:Add the parts to the daily scope of `Components.dc.html` after Builder B ends. - why:`DailyComponents.dc.html:15`; `review/cross-screen-plan.md:31`.
- S30 - status:OPEN - action:YES - Main already lost its chips, and its header has no pill - The `/compact` and `/clear` chips are gone. Main keeps Needs you in the chat (R6). - fix:Drop the chip item. Put the strip at the header right, in place of "Earlier days are in the diary on the right". - why:`Main.dc.html:26` ("Earlier days are in the diary on the right"), `:181` (placeholder); `review/cross-screen-plan.md:19`.
- S31 - status:OPEN - action:YES - Proposal S1: the lens context bar duplicates the popover - Adopt. - fix:Show the chip of the session in the lens header, with its popover. Delete the bar. - why:`DailyLens.dc.html:129` ("You talk to this chat in its own context").
- S32 - status:OPEN - action:YES - Proposal S2: three copies of the context trigger - Adopt. - fix:Each Daily board imports the strip from the daily scope of `Components.dc.html`. - why:`SlashStatus.dc.html:29-31`; `SlashPlan.dc.html:29`; `SlashSchedule.dc.html:30-32`.
- S33 - status:OPEN - action:YES - Proposal S3: canvas rules 5, 9 and 11 know one agent - Adopt with the texts of Section D "canvas.json". - fix:Section D. - why:`canvas.json` note s1, rules 5, 9, 11; `ag/declarations.ts:15-45`.
- S34 - status:OPEN - action:YES - Proposal S4: feature chat answers under KanthorD - Adopt in the cross-screen pass. - fix:Plain-text answers in a feature chat carry "Advisor". - why:`MissionChat.dc.html:66-69`; sender rule (C.5).
- S35 - status:OPEN - action:NO - Proposal S5 and S6 repeat tracked items - "claim" in the pause confirm and the 22:00 compaction are already on the cross-screen work list. - fix:None here. - why:`review/cross-screen-todo.md:81`, `:89`; `review/cross-screen-plan.md:27`, `:43`; `review/daily-context-review.md:43` (S29).
- S36 - status:OPEN - action:NO - Proposal S7 and S8 - Agree: the Escalation agent is no `@` target, and the Rail lists no session. - fix:None. - why:`Main.dc.html:202` (Escalation suggestion); `wb.md:40`.

### HANDOFF gaps

- S37 - status:OPEN - action:YES - G1 duplicates the Spec item - The Spec already adds "the Daily agent beside `swe@1` and `re@1`" to HANDOFF. - fix:One item under Agent component: `daily@1`, `workbench: true`, a Role prompt, no built-in tool (S9). - why:`review/slash-review.md:374`; `ag/declarations.ts:15-51`; `ag/catalog.ts:102-111`.
- S38 - status:OPEN - action:NO - G2 records an absence - "Record that X has no entry" is no act. The Advisor already has a HANDOFF line from the `/plan` review. - fix:None. The Escalation agent stays with the Needs you design. - why:`review/cross-screen-todo.md:20`; canvas rule 5.
- S39 - status:OPEN - action:YES - G3 thread record - Adopt. Its readers: the tool set (B2, B3), the strip, the result post and the diary. - fix:Keep `workbench_daily_session { session_id, human, kind, created_at }`. - why:`wb/contract.ts:143-149` (create takes no thread).
- S40 - status:OPEN - action:YES - G4 handoff operation - Adopt with B1 and S10. It also posts the handoff card. - fix:`workbench.daily.handoff { agent_name, request }` creates a session with the enablement default configuration, writes G3, posts the handoff card into the main session, and sends the request. At the run settle it posts the result card (B1). - why:`engine/docs/cli/agent.md:254` (`default_configuration`); `wb/service.ts:663-667`.
- S41 - status:OPEN - action:YES - G5 and G8 put thread fields on the global list - `workbench.session.list` reads every session file of every agent. Its reader, Workforce › Workbench, needs no context field. L1 already needs the run start and the act of a pending approval, and the list summary holds no `input`. - fix:Merge G5 and G8 into one L1 `wait` operation `workbench.daily.events { version? }`. It answers each thread session of the human: `agent_name`, `kind`, `run_active`, `run_started_at`, `pending_approval` with `input`. L2 adds `context_usage`, `compacting`, `compaction_error`, `compaction_count`, `last_compaction_at`. - why:`wb/sessions.ts:58-73`; `wb/service.ts:707-719`; `wb/contract.ts:53-56`, `:82-85`; `review/daily-context-review.md:39-40` (S25, S26).
- S42 - status:OPEN - action:YES - G9 L3 handoff approval - Adopt. - fix:Keep G9. Add the buttons [Approve] [Edit the request] [Reject] (C.12 scenario 9). - why:`wb.md:61-63`; `docs/brainstorm/architecture.md:205-208`.
- S43 - status:OPEN - action:YES - G10 session files - Adopt, merged into the Spec item B8. - fix:One Footprint line. - why:`docs/brainstorm/footprint-service.md:53`, `:64`; `review/slash-review.md:125`.
- S44 - status:OPEN - action:YES - No item renders an act in words - The approval card shows "the act in words". The pending approval holds the raw tool input only. - fix:HANDOFF item under the dashboard: one words renderer per mutation operation that a Daily session can call. With no renderer, the card shows "Approve this call?" and the input as indented JSON. - why:`wb/contract.ts:82-85`; `wb.md:25`; `review/cross-screen-plan.md:18` (R4).
- S45 - status:OPEN - action:YES - No page records Daily - `docs/brainstorm/` names no Daily thread, agent or handoff. - fix:Add a "Daily thread" section to `wb.md` when this spec lands. Until then the HANDOFF items of Section E hold it. - why:`grep -rl Daily docs/brainstorm` finds nothing; `CLAUDE.local.md` "Sync brainstorm".

## Section B: Decisions for Ulrich

Each decision changes the Agent component, the Workbench Service and the dashboard.

1. **What "invoke an agent" means.**
   - Aelita wants delegation: `@` starts a new workbench session of that agent. Daily shows its live state, its approvals and its answer. The lens shows its full work. Reason: pi gives one context per session, and the Workbench already runs many sessions with approvals.
   - Inline voice in the Daily session: no new record, but one context and one run, so two agents never work at once.
   - pi sub-agent tool inside the Daily run: parallel, but a second agent mechanism with no session file, no approval and no credential release.
2. **Who starts an invoked agent.**
   - Aelita wants the human only in L1, then Daily through an approval card in L3. Reason: each act that an agent proposes waits for a human approval with the exact act.
   - Human only, always: fewest approvals, but Daily never offers a handoff as an act.
   - Daily starts agents with no approval: fastest, but injected text can start sessions and spend tokens.
3. **The main agent.**
   - Aelita wants a new catalog agent `daily@1` with no built-in tool. Reason: the `re@1` and `swe@1` Roles judge or change a node, and Daily reads KanthorD state through operation tools only.
   - Reuse `re@1`: no catalog change, but its Role judges one node, and it holds file tools with no place guard.
   - Reuse `swe@1`: no catalog change, but it holds `bash` and `write` with no sandbox.

Rulings that Aelita takes (one component, no breaking change). Ulrich can override each one.

4. **What Daily reads of a result.** Ruling: `content` holds the agent name, the session ID, the end state and the time. `details` holds the result text. Daily reads the text with `workbench--session--get` when the human asks.
   - Result text in `content`: Daily answers follow-ups at once, but the text of one agent steers each later Daily turn.
5. **The thread record.** Ruling: `workbench_daily_session` with four columns (G3).
   - Derive the thread from session names: no table, but a rename breaks the join.
6. **How much of the work shows inline.** Ruling: live state on the handoff card, the answer on the result card, the full work in the lens.
   - Full transcript inline as a collapsible thread: no lens click, but long tool output fills Daily.
   - Result only, no live state: the quietest thread, but the human cannot see that an agent works.
7. **Which agents L1 offers.** Ruling: `re@1` only. `swe@1` joins after audit item B1 and L3-D38.
   - Both in L1: more reach, but `bash` with no sandbox one `@` away from untrusted inbox text.

## Section C: Final spec for `DailyAgents.dc.html` (replaces `DailyContext.dc.html`)

### C.1 Model

- The Daily thread is the view of one human over a set of workbench sessions. The record `workbench_daily_session` (G3) lists them.
- **Main session.** A session of `daily@1`. A fresh context starts a new main session with a pi `parentSession` link (review S23). The chain is the Daily chat of canvas rule 9.
- **Invoked session.** One session per handoff. A lens reply continues it with `workbench.session.message`.
- Each session holds its own pi context, model, effort, tools, run and approvals. Runs of different sessions run at once. A session holds one run at a time.
- A handoff uses the `default_configuration` of the enablement of that agent.
- **Who can be invoked.** Each enabled catalog agent with `workbench: true` (L1: `re@1`; later `swe@1`, B4). The Advisor is reached through `/plan` and a feature chat. The Escalation agent is no target.
- **Tools.**
  - Main: the `human` operation tools, minus every `workbench.*` mutation. No built-in tool. L3 adds `workbench--daily--handoff`.
  - Invoked: the tools of its catalog declaration, minus every `workbench.*` tool.
  - Each mutation call waits for a human approval.
- **What enters the main session file.** Two custom message kinds, posted with `sendCustomMessage(…, { triggerTurn: false })` (B1):
  - `kanthord.daily.handoff`: `content` = target agent, session ID, the request, time. `details` = display data.
  - `kanthord.daily.result`: `content` = agent, session ID, end state, time. `details` = the result text and its entry ID.
- Approval cards and receipts never enter the main session file. They render live from `workbench.daily.events` and, for a past day, from the tool entries of the session that asked.
- Every authenticated human can invoke every enabled agent. The sessions belong to the thread of that human.

### C.2 Header

- Left: "Daily" and "Sat 5 Dec · the orchestrator". Badge "Agents · planned".
- Right: the agent strip, then the pill "Needs you · 13". The pill toggles the inline Needs you panel (R6).

### C.3 Agent strip and chips

- Order: the Daily chip first. Then each invoked session that works, waits for you or compacts, oldest first. At most 3 invoked chips, then "+<n>", which opens a list of the rest.
- Chip text: the visible agent name, then one state.
  - Idle: no state word.
  - "works <m:ss>", from `run_started_at`.
  - "waits for you", amber.
  - "compacts".
- A second open session of one agent adds its order: "Reviewer · re@1 · 2".
- Each working invoked chip carries ■ (label "Stop Reviewer · re@1"). The Daily chip has no ■.
- No number of context, tokens or cost on a chip.
- An invoked session leaves the strip when its run ends. It returns when a lens reply starts a run.
- Each invoked agent gets one fixed accent dot from a list of four. The name stays the identity.
- Visible names come from a fixed dashboard map: `daily@1` → "Daily", `re@1` → "Reviewer · re@1", `swe@1` → "Engineer · swe@1".

### C.4 Popovers

One popover per chip. It opens on click and closes on Escape or a click outside (DailyContext B3, S7, S8 rules).

Daily popover:

```
Daily · main agent
Model claude-opus-4-5 · effort medium
Idle
Context 38% of 200k tokens
Compacted 3 times · last at 15:12. Each message stays in this chat.
Daily compacts by itself near 92%.
[Start a fresh context]
```

Invoked popover:

```
Reviewer · re@1
Check the criterion of “Backfill credential ids”…
Model gpt-5 · effort high
Works 1:40 · started 16:08
Context 9% of 400k tokens
Reviewer · re@1 compacts by itself near 96%.
[Stop]  [Open in the lens]
```

- Line 2 of an invoked popover: the session name, the first words of the request.
- State line: "Idle" (Daily) or "Idle · last answer <time>" (lens), "Works <m:ss> · started <time>", "Waits for you since <time>", "Compacts its context. The work continues after it."
- Size unknown: "Size known after the next answer." in place of the Context line.
- Compaction line: omitted at 0.
- Failure line, Daily: "Compaction failed at 16:08. Daily tries again before the next answer. If it fails again, start a fresh context."
- Failure line, invoked: "Compaction failed at 16:09. Reviewer · re@1 tries again before the next answer. If it fails again, hand off to a new session."
- Auto line: "<Agent> compacts by itself near <p>%." p = round((window − 16384) / window × 100). Add " No action needed." at 80% or more, except in the failure state.
- Buttons: [Stop] while it works (invoked). [Go to the approval] while it waits. [Open in the lens] (invoked). [Start a fresh context] (Daily only).
- Leave out: tokens in numbers, cost, turn count, tool count, session ID, resume command.

### C.5 Sender rule

- Model output carries the visible agent name: "Daily · 16:10", "Reviewer · re@1 · 16:12 · result to Daily".
- A card that no model wrote carries "KanthorD" and the footer "No model turn": handoff, stop, failure, refusal, divider, command cards.
- An approval card carries "KanthorD · <time> · approval" and the first line "<Agent> asks".
- Model text renders as Markdown. An image shows as its alt text (`wb.md:24`).

### C.6 Mention and handoff card

- `@` opens the picker. Groups: "Agents", then "Chats". At most 8 rows.
  - "Reviewer · re@1" · muted "new session · reads and judges, changes no file".
  - "Engineer · swe@1" · muted "new session · works in its own directory". Board note: "Engineer joins after the tool sandbox of the Workbench."
  - Chats: the DailyLens rows.
  - With no enabled agent: "No agent is enabled · Open the agents page".
- A pick inserts an atomic chip at the draft start. Backspace at the draft start removes it.
- A draft that starts with "@" and holds no chip: "No agent or chat has that name. Type @ and pick one from the list."
- Composer placeholder: "Message Daily · / for commands · @ to hand off to a chat or an agent".
- No `/agent` command.

Handoff card (sender "KanthorD · 16:10 · handoff", planned badge, footer "No model turn"):

```
To Reviewer · re@1 · new session
Request        Check the criterion of “Backfill credential ids” against the duplicate email rule.
Daily attached nothing
Not attached   the Daily transcript, other sessions
Sent ━━  Works 0:01 ━━  Result ──
```

- Step 2 shows "Works <m:ss>", or "Waits for you" with [Go to the approval].
- Step 3 ends as "Result · <time>", "Stopped · <time>", "Failed · <time>" or "Not started · <time>".
- A session that is idle with no result card shows "No result". Example: KanthorD stopped during the run.

### C.7 Running state and Stop

- Daily and invoked agents work at once. Each chip shows its own clock.
- The composer belongs to Daily. While Daily works, it shows [Stop Daily] and Send.
- While Daily works, Send is on only for a draft with a chip. Other drafts show "Daily answers now. Stop Daily, wait, or hand off with @."
- ■ on a chip calls `workbench.session.abort` for that session, with no confirm. Other sessions keep working.
- A Stop rejects the pending approval of that session (C.9).

### C.8 Result card and lens

Completed (sender "Reviewer · re@1 · 16:12 · result to Daily"):

```
The criterion asks for one account per email. 212 rows share an email, so the node cannot pass until the backfill merges them.
Daily reads this text only when you ask about it.
[Continue in the lens]
```

- After a lens reply, the card adds "Continued in the lens · <n> messages · last <time>".
- Stopped (sender "KanthorD · 16:10 · result"): "Stopped · 16:10", "Reviewer · re@1 gave no result. Open it in the lens to send a new message." [Open in the lens].
- Failed (sender "KanthorD · 16:11 · result"): "Failed · 16:11", "Engineer · swe@1 ended with an error. The lens shows the error." [Open in the lens].
- Not started (sender "KanthorD · 16:10 · result"): "Not started · 16:10", "The model runtime refused the configuration of re@1. Open the agent page." [Open the agent page].
- Lens header: "Lens · Daily › Reviewer · re@1", the chip of that session with its popover, [Close lens]. No context bar.
- Lens body: every message and tool step of the session, as the Workbench chat shows them, live.
- Lens composer placeholder: "Reply to Reviewer · re@1". A draft that starts with "/" shows "Commands run in the Daily composer." and does not send.
- Close lens posts nothing.

### C.9 Approvals and Needs you

- Each pending approval of a thread session shows one card at the bottom of the thread, in time order.

```
KanthorD · 16:10 · approval
Engineer · swe@1 asks
Approve this act?
Snooze Issue 117 · Linh: “also handle the empty list” to Mon 7 Dec 09:00
The item leaves Needs you until then.
[Approve]  [Reject]
```

- Approve calls `workbench.session.approve` with `approved: true`. Receipt "Approved · 16:11".
- Reject: receipt "Rejected · 16:11" and "Engineer · swe@1 gets a blocked call."
- A Stop of that session: "Rejected · 16:11" and "You stopped Engineer · swe@1, so the call ended."
- A server stop: "Rejected · 16:11" and "KanthorD stopped at 16:11, so the call ended."
- A 404 on decide: "Ended · 16:11" and "This approval no longer waits."
- Needs you row, section "Holds work", quick: badge "Approval · swe@1", title = the act in words, sub "Daily › Engineer · swe@1 · since 16:10", holds "Holds the run of Engineer · swe@1", [Approve] [Reject]. It counts in "Needs you · <n>".
- A decision on the card or on the row closes both, with the same receipt.

### C.10 Slash commands

- A command runs with no model turn and belongs to no agent. Its card shows "KanthorD".
- Commands register in the main session only. The lens composer has no `/` menu.
- No command starts, addresses or stops an agent.
- `/plan` keeps the chat target of the handoff card.
- `/schedule`: an item created through the L3 agent tool shows "Daily asks" on its approval card.

### C.11 Fresh context, day close, diary, past day

- Fresh context applies to Daily only. Invoked sessions keep their own context. A new handoff starts a new session.
- Confirm: "Daily starts a new session and no longer reads the messages above. They stay here. Your schedule and Needs you stay." While an invoked session works or waits, add "Agents that work keep working. Their results post here." [Start fresh] [Cancel].
- Divider: "Fresh context at 16:10. Daily no longer reads the messages above. They stay here." Footer "No model turn".
- A result of an earlier handoff posts into the newest main session.
- Day close runs no compaction (Spec S7). The strip is not scoped to a day. A card posts on the day that it arrives, marked "from Fri 4 Dec" when its handoff is from an earlier day.
- Diary line per handoff: "<Agent>: <request, first 8 words> · <end state> <time>".
- A past day shows each card with its sender and no strip.

### C.12 Scenarios

The preview bar holds one pill per scenario. Each card in a planned state carries the planned badge. World clock Sat 5 Dec 16:10. Needs you holds 13 items before each scenario.

1. **Daily chip and popover.**
   - Input: pick the scenario. The strip shows "Daily". Click it.
   - Expected: the Daily popover of C.4. A second preview bar holds the seven DailyContext states: open, right after a compaction, start a fresh context, ask about an old message, high usage, Daily is answering (with Compact now), compaction failed.
   - Expected per state: the DailyContext texts, with the C.4 title and the C.11 confirm. In "Daily is answering" the chip reads "Daily · works 0:12" and the composer shows [Stop Daily].
2. **Invoke an agent.**
   - Input: type `@re`, pick "Reviewer · re@1", type "Check the criterion of “Backfill credential ids” against the duplicate email rule.", Send.
   - Expected: the handoff card of C.6 at 16:10, and the chip "Reviewer · re@1 · works 0:01 ■". No Daily answer. The Daily chip stays idle.
   - Input: click the preview "Result arrives".
   - Expected: step 3 "Result · 16:12", the completed result card of C.8, and the chip leaves the strip.
3. **Agent popover.**
   - Input: pick the scenario. Click "Reviewer · re@1 · works 1:40".
   - Expected: the invoked popover of C.4.
   - Input: preview "Compacts".
   - Expected: chip "Reviewer · re@1 · compacts", state line "Compacts its context. The work continues after it."
   - Input: preview "Compaction failed".
   - Expected: "Context 97% of 400k tokens", the invoked failure line, no "No action needed". The chip keeps "works".
4. **Three agents at once, Stop one.**
   - Input: pick the scenario.
   - Expected: "Daily · works 0:12", "Reviewer · re@1 · works 1:40 ■", "Engineer · swe@1 · works 0:20 ■". Composer: [Stop Daily], Send off, draft "Where is Passkey sign-in now?", reason "Daily answers now. Stop Daily, wait, or hand off with @."
   - Input: replace the draft with the chip "Reviewer · re@1" and "Check the rate limit criterion of Reset token audit.", Send.
   - Expected: a second handoff card, and the chip "Reviewer · re@1 · 2 · works 0:01 ■".
   - Input: ■ on "Reviewer · re@1".
   - Expected: no confirm. Its step 3 "Stopped · 16:10", the stopped result card, and the chip leaves. Other chips keep working.
   - Input: [Stop Daily].
   - Expected: the Daily answer ends with "Stopped · 16:10". Send turns on.
5. **Approvals from two agents.**
   - Input: pick the scenario.
   - Expected: chips "Daily · waits for you" and "Engineer · swe@1 · waits for you", both amber. "Needs you · 15". At the bottom: a 16:09 card with "Daily asks", "Approve this schedule?", "Reminder · Mon 7 Dec 09:00 · “Check the empty-list fix of Issue 117”". Then the 16:10 card of C.9.
   - Input: [Go to the approval] in the Engineer popover.
   - Expected: the thread scrolls to the 16:10 card, and focus moves to [Approve].
   - Input: Approve on the Engineer card.
   - Expected: "Approved · 16:11". The chip turns to "works". "Needs you · 14".
   - Input: open the Needs you panel. Reject on the row "Approval · Daily".
   - Expected: the row and the card show "Rejected · 16:11" and "Daily gets a blocked call." "Needs you · 13".
6. **Lens on an agent session.**
   - Input: in scenario 2 after the result, click [Continue in the lens].
   - Expected: the lens of C.8 with the session messages. The lens chip shows "Reviewer · re@1" idle.
   - Input: type "Which rows break it?" and Send.
   - Expected: the lens chip and the strip chip read "works 0:01". The answer posts in the lens only. The result card adds "Continued in the lens · 2 messages · last 16:13".
   - Input: type "/status", Send.
   - Expected: "Commands run in the Daily composer." Nothing sends.
   - Input: [Close lens].
   - Expected: the lens closes. Daily gets no new card.
7. **Start refused and run failed.**
   - Input: preview "Refused configuration", then Send a handoff to Reviewer · re@1.
   - Expected: step 3 "Not started · 16:10" and the not-started card of C.8. No chip.
   - Input: preview "Run fails" with "Engineer · swe@1 · works 0:40".
   - Expected: step 3 "Failed · 16:11", the failed card of C.8, and the chip leaves.
   - Input: preview "KanthorD stops" with a pending Engineer approval.
   - Expected: the card shows "Rejected · 16:11" and "KanthorD stopped at 16:11, so the call ended." The row leaves Needs you. The handoff card shows "No result".
8. **Fresh context while an agent works.**
   - Input: with "Reviewer · re@1 · works", open the Daily popover, click [Start a fresh context].
   - Expected: the confirm of C.11 with the agent sentences.
   - Input: [Start fresh].
   - Expected: the divider of C.11. The Reviewer chip stays. The Daily popover shows "Size known after the next answer."
   - Input: preview "Result arrives".
   - Expected: the result card posts under the divider at 16:12.
9. **Daily proposes a handoff (L3).**
   - Input: type "Ask the reviewer whether Backfill credential ids can pass.", Send.
   - Expected: "Daily · 16:10": "Reviewer · re@1 can judge it. Approve the handoff below." Then the card "KanthorD · 16:10 · approval", "Daily asks", "Start Reviewer · re@1 with this request?", "Request: “Judge whether Backfill credential ids can pass its criterion.”", "Daily attached: the criterion of Backfill credential ids". [Approve] [Edit the request] [Reject].
   - Input: Approve.
   - Expected: "Approved · 16:11", then the handoff card with "Daily attached" filled, and the Reviewer chip.
   - Input (reset): Edit the request.
   - Expected: the composer gets the chip "Reviewer · re@1" and the request. The card shows "Moved to the composer · 16:11", and Daily gets a blocked call.
   - Input (reset): Reject.
   - Expected: "Rejected · 16:11" and "Daily gets a blocked call."

### C.13 Board rules

- Canvas place: the place of `DailyContext.dc.html` (x 12540, y 0). Title "Daily · agents (planned)".
- Import the Rail and the strip parts. Diary on the right.
- No operation name, no "mission", no "claim" in visible text. Receipts "<Result> · <time>".
- No code comment. Follow the `x-dc`, `helmet`, `sc-if`, `sc-for` and `data-props` pattern of the siblings.
- One document Escape listener, removed in `componentWillUnmount`. Timers cleared in `componentWillUnmount`.
- Each button keeps a 36 px minimum height. ■ has an `aria-label` with the agent name.

### C.14 Layers and acceptance checks

- **L1: hand off to `re@1`.** Needs G1, G3, G4, `workbench.daily.events` (L1 part), the tool rules of B2 and B3, and the renderer of S44.
  - A1: an LLM stub on loopback. `workbench.daily.handoff { agent_name: "re@1", request }` creates one `re@1` session. The main session file then holds one `kanthord.daily.handoff` entry and, after the run, one `kanthord.daily.result` entry.
  - A2: the stub records the next Daily request after a result. Its messages hold the result `content` and never the result text.
  - A3: the stub makes `re@1` call a mutation tool. `workbench.daily.events` answers one `pending_approval` with `input`. Approve runs the operation once.
  - A4: an abort of the `re@1` session leaves the Daily run active.
  - A5: the stub asks for the tool list of each session. The `re@1` list holds no `workbench--*` tool. The Daily list holds no `workbench.*` mutation tool.
  - Unit tests: the tool filter by session kind (`wb/tools.test.ts`); the mention chip parse (dashboard).
- **L2: per-agent context.** Needs the L2 fields of `workbench.daily.events` and review S23. Popovers with context, compaction and failure. Fresh context with the parent link.
- **L3: Daily proposes a handoff.** Needs G9. Scenario 9.
- **L4: scale and `swe@1`.** Needs audit item B1, L3-D38, the diary store of review S24, and the Footprint rule. `swe@1` in the picker, diary lines, carry across 23:59.

## Section D: Change list for the other boards

Builders A, B and C edit the Daily boards now. Apply these changes after their pass ends (`review/cross-screen-todo.md:111`).

- **`Main.dc.html`**: header right shows the strip with the Daily chip only, in place of "Earlier days are in the diary on the right". The 09:14 sender becomes "Daily · 09:14 · feature status · Acme Platform › Passkey sign-in". Placeholder becomes "Message Daily · / for commands · @ to hand off to a chat or an agent". Label "Message Daily".
- **`DailyLens.dc.html`**: header line "Daily context: …" becomes the strip, left of the "Needs you" pill. Picker groups "Agents", then "Chats", with the atomic chip. Handoff and lens-closed senders become "KanthorD" with "No model turn". The lens context bar goes; the lens header shows the chip of a chat session. The fallback text becomes "No agent or chat has that name. Type @ and pick one from the list."
- **`DailyContext.dc.html`**: removed from the canvas. `DailyAgents.dc.html` takes its place and its seven states (C.12 scenario 1).
- **`DailyDay.dc.html`**: the 08:31 handoff sender becomes "KanthorD". The 10:21 approval card adds the first line "Daily asks". Model answers carry "Daily". No strip.
- **`Diary.dc.html`**: no change. The 23:59 writer adds handoff lines in L4 (C.11).
- **`SlashStatus.dc.html`**: the "Context 38%" button and its popover become the strip with the Daily chip and the Daily popover of C.4. Cards keep "KanthorD".
- **`SlashPlan.dc.html`**: the static "Context 38%" becomes the strip. The `/plan` handoff and lens-closed senders become "KanthorD" with "No model turn".
- **`SlashSchedule.dc.html`**: the context button becomes the strip. The agent approval card adds "Daily asks" under the KanthorD sender. Footer "Held from a Daily turn until you decide". Reject line "Daily gets a blocked call."
- **`SchedulePage.dc.html`**: no change. Every session of the Daily thread shows as the source chat "Daily".
- **`Components.dc.html` (daily scope, shown by `DailyComponents.dc.html`)**: add the agent chip (four states), the agent popover, the handoff card with an agent target, the result card (completed, stopped, failed, not started), the approval card with the asker line, the Needs you approval row, and the sender rule.
- **`Rail.dc.html`**: no change. Workforce › Workbench lists the sessions.
- **`canvas.json`**: replace the DailyContext board entry with `DailyAgents.dc.html`, title "Daily · agents (planned)". Rule 5: "The Daily agent, Escalation and Advisor are planned. Worker and the workbench agents swe@1 and re@1 are built." Rule 9, first sentence: "One Daily thread per human: the Daily agent plus the agents that the human invokes, each in its own session and context." Rule 9, fresh context: "A fresh context starts from the Daily popover and applies to the Daily agent only." Rule 11, first sentence: "@ sends a handoff to a chat or an agent."

## Section E: HANDOFF items

Agent component
- Add `daily@1` to `AGENT_DECLARATIONS` and the catalog: `workbench: true`, a Role prompt for orchestration, no built-in tool. Replaces the Spec line "the Daily agent beside `swe@1` and `re@1`".

Workbench Service
- Add the record `workbench_daily_session { session_id, human, kind: main | invoked, created_at }`.
- Add `workbench.daily.handoff { agent_name, request }`: create with the default configuration, write the record, post the handoff card, send the request, post the result card at the run settle.
- Post Daily cards with `sendCustomMessage(…, { triggerTurn: false })`, or `appendCustomMessageEntry` when no agent is open. Never use `deliverAs: "nextTurn"`.
- Add the `wait` operation `workbench.daily.events`: thread sessions with run state, `run_started_at` and `pending_approval` with `input` (L1); context fields (L2).
- Tool sets by kind: an invoked session holds no `workbench.*` tool; a main session holds no `workbench.*` mutation tool until L3.
- No workbench session holds `workbench--session--approve`, Daily or not.
- At L3, `workbench--daily--handoff` is a mutation tool of the main session only. Its approval card shows the agent, the request and each attachment in words.
- Offer `swe@1` as a handoff target only after audit item B1 and L3-D38.
- Record the Daily thread in a "Daily thread" section of `workbench-service.md` when this spec lands.

Footprint Service
- Extend the Spec item B8: each handoff adds one `workbench` session file, and the kind has no cleanup rule.

Dashboard (`apps`)
- One words renderer per mutation operation that a Daily session can call. With none, the card shows "Approve this call?" and the input as indented JSON.
- The fixed map of visible agent names: `daily@1` "Daily", `re@1` "Reviewer · re@1", `swe@1` "Engineer · swe@1".
- The atomic mention chip in the Daily composer.
