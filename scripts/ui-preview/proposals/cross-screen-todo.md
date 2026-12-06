# Cross-screen pass (after the five command boards)
Ulrich approved: apply B1 (Project, Feature, Node; never "mission"; plan file prefix <feature-slug>--) and B2 (Apply from mission.export + feature draft; Apply off when a change touches another feature) to all screens. See review/slash-review.md.

From the /status board review:
- Spec B10 + example 3: swe@1 not coder@1; cooldown line only while every copy cools; one clear removes it.
- Spec S13: "<n> nodes wait in the queue." replaces "can be claimed now".
- Spec Node status: no "Claimable" line (eligibility get not implemented).
- Spec example 1: Acme Mobile counts and why lines from B7, no box-mac quote.
- Spec Read failed code gateway.invocation.timeout; Unknown command drops "Nothing goes to the model."
- Spec /status ac: Account recovery removed; project rows show slugs.
- B1 names: display name from the Rail block (one block per project, UI record); engine name is a slug.
- Spec S12 premise ("project names hold spaces") false; /plan longest-name rule changes to block display name or slug.
- Main: running lines without phase/bar; Session revoke on passkey removal Blocked (card Blocked 3, Pending 5); labels "Edit in Passkey sign-in"/"Open in Passkey sign-in"; Bakery client in Project filter.
- HANDOFF Workbench: feature chat record holds project, slug, display name (S16).
- HANDOFF Agent: cooling covers the server copy only (S17).

From the /since board review: see the Cross-screen section of slash-since-review.md (spec time grammar, Since card definitions and reads, default window after a fresh context, worked example 4, feature pill 7 in spec and MissionChat, HANDOFF act-trace item under Mission Service, DailyReport rows and header, Android discard vs retire).
- Main 07:00 summary: change '31 nodes ended and 22 completed' to '20 nodes ended and 11 completed' (and the 31/22 stat tiles), per SlashSince world clock.

From the /plan board review: see the Cross-screen section of slash-plan-review.md (spec /plan resolution, name and slug rule, existence check incl. node prefix, texts, runtime for feature chats, handoff card and lens summary, HANDOFF Workbench /plan record + Advisor session, DailyLens summary from chat state, PlanFresh 'Daily attached nothing', canvas rule 11).

# Ruling 2026-12-05 (Ulrich): merge /since into /status
- /status takes from=<date> (the /since window). /since leaves the command list.
- /status works in Daily and in a project or feature chat; only the scope differs, and the engine handles the scope later.
- Build the merged /status board with the same protocol (builder + Opus review + fix pass) AFTER /plan, /remind and the context popover are finished. It replaces SlashStatus and SlashSince on the canvas.

# From slash-remind-review.md (2026-12-05)

- Spec "Time grammar" (`slash-review.md:178`): replace "A past time answers 'That time is in the past.'" with "A bare clock earlier than now means tomorrow. There is no past answer." Delete the `/remind` sentence of the SlashSince cross-screen item (`review/slash-since-review.md:33`). It contradicts the owner ruling.
- Spec `/remind` rules: add the B4 check, the S9 limit of 30 days, the S2 list for `/remind` with no argument, and the S3 zone rule. Menu row: "/remind <when> <text> Remind you in Daily · planned" (`slash-review.md:191`).
- Spec cards and example 6 (`slash-review.md:257-258`, `:346-352`): sender "KanthorD · 16:10 · reminder" with a planned badge. Set card receipts "Posted · <day> <time>", "Reminder canceled · <time>". Late post: badge "late · due <time>" and "KanthorD started at <time>. Reminders that were due while it was stopped post now."
- Main 09:00 reminder (`Main.dc.html:101-104`): it holds the same text that the human sets again at 16:10 for Monday. "Snooze to Mon" breaks the snooze rule, because a 09:00 post snoozes to 14:00. Use another text, the button "Snooze to 14:00", the meta line "Set Fri 4 Dec 17:30 in Daily" and the planned badge.
- DailyDay (`DailyDay.dc.html:60-61`): "Done at 10:20." becomes the receipt "Done · 10:20". Add the planned badge.
- SlashPlan (`SlashPlan.dc.html:241-245`): delete the `/since` row, and use "Remind you in Daily". SlashStatus and SlashSince keep their menus until the merged `/status` board replaces them (`review/cross-screen-todo.md:22-25`).
- HANDOFF › Workbench Service, reminder store (`slash-review.md:374`): the record holds the human, the instant in UTC, the zone, the text, the source chat and the state (set, posted, done, canceled). The timer posts with `pi.sendMessage` and `triggerTurn: false`. At start, each unposted reminder with a past instant posts with "late". The dashboard sends the browser zone with each message (S3).
- Needs you rules (canvas rule 14 or `review/needs-you-review.md`): "To come back to a thread, use Snooze on its row. `/remind` holds free text." (S1).

- Spec /remind grammar: Edit of a reminder 8 to 30 days ahead cannot be written back in the grammar (weekday form covers 7 days). Add a date form such as `14 dec 09:00` to the grammar, or let Edit keep the instant and change only the text.

# From daily-context-review.md (2026-12-05)

- S22 - status:OPEN - action:YES - Spec line 3 claims too much - An answer reads KanthorD state only when the model calls a read tool. A command always reads. - fix:Replace spec line 3 with "Daily compacts by itself near <p>%. No action needed." Define p as round((window − 16384) / window × 100). Add the failure line of S11 and the scenario of S12 to the spec. - why:`slash-review.md:241`; `wb/tools.ts:53-60` (read tools that the model can call); `pi/docs/compaction.md:29-35`.
- S23 - status:OPEN - action:YES - The Daily chat spans more than one session - A fresh context creates a second Workbench session. `workbench.session.create` takes no parent, so no record joins the two sessions into one chat. pi has `parentSession` for this. - fix:Add a HANDOFF item under Workbench Service. The Daily chat is the ordered list of Daily sessions of the human. `workbench.session.create` takes an optional parent session and passes it as `parentSession`. - why:`wb/contract.ts:143-148`, `wb/sessions.ts:80`; `pi/dist/core/session-manager.d.ts:13-16`, `pi/docs/session-format.md:72-76`; owner ruling (the chat shows every message).
- S24 - status:OPEN - action:YES - The diary has no owning page and no store - Scenario 4 and the Diary board need a diary that Daily can read. No page under `docs/brainstorm/` or `engine/` names it. It is the only source of a retirement reason. - fix:Add a HANDOFF item under Workbench Service for the diary store, its writer at 23:59 and a read tool for Daily. Until then, scenario 4 cites the diary as planned. - why:`grep -ri diary docs/brainstorm engine/docs engine/src` finds nothing; `ms.impl.md:1130`; `Diary.dc.html:30`.
- S25 - status:OPEN - action:YES - Context usage with no open agent - The Workbench opens the agent at the first message. Before that, after a create or a server start, no `getContextUsage` exists. A fresh session with an open agent and no message gives 0, not null. - fix:Extend the S8 HANDOFF item: `workbench.session.get` answers `context_usage: null` when no agent is open or right after a compaction. The board keeps "Context ?" after a fresh context, for this reason. - why:`wb/service.ts:674-675`; `pi/dist/core/agent-session.js:3438-3471`, `pi/dist/core/compaction/compaction.js:110-122`, `:137-168`; spec S8 (`slash-review.md:137`).
- S26 - status:OPEN - action:YES - No compaction state on the Workbench events - The run snapshot holds no compaction flag and no compaction error. A failed compaction writes no entry, so the dashboard cannot know it. - fix:Add a HANDOFF item under Workbench Service: the run snapshot holds `compacting` from `isCompacting`, and the session keeps the last `compaction_end.errorMessage` until the next success. - why:`wb/contract.ts:87-93`; `pi/dist/core/agent-session.d.ts:61-79`, `:458`; `pi/docs/compaction.md:98`.
- S27 - status:OPEN - action:YES - Sibling headers show a static Context line - SlashRemind, SlashPlan, SlashSince and SlashStatus show "Context 38%" as text. Main has no Context line and no pill, and still shows the `/compact` and `/clear` chips. - fix:Use the trigger button of this board in each Daily header. Delete the chips of Main (spec S2). - why:`SlashRemind.dc.html:30`, `:453`; `SlashPlan.dc.html:30`; `SlashSince.dc.html:29`; `SlashStatus.dc.html:29`; `Main.dc.html:24-25`, `:165-167`.
- S28 - status:OPEN - action:YES - Canvas registration and rule 9 - `canvas.json` holds no board entry for DailyContext. Rule 9 still says "Compact and clear change the agent context only". - fix:Add a board entry "Daily · context popover (planned)" beside the slash boards. Apply the rule 9 text of spec S2. - why:`canvas.json` boards list; `canvas.json` note s1, rule 9; spec `slash-review.md:131`.
- S29 - status:OPEN - action:YES - DailyDay compacts at 22:00 with no run - The marker shows a compaction at 22:00 after the last message of the day. That is the scheduled day-close compaction that spec S7 deletes. - fix:Move the marker after an exchange, for example after "Leave it for tomorrow morning", or delete it, as S7 states. - why:`DailyDay.dc.html:80-82`; spec `slash-review.md:136`; `pi/docs/compaction.md:37`.
- S30 - status:OPEN - action:YES - Two words for one meaning - The divider says "New context" and the button says "fresh context". - fix:Use "fresh context" in the spec divider: "Fresh context at 14:02. Daily no longer reads the messages above. They stay here." - why:`slash-review.md:246-247`; ASD-STE100 rule: one word per meaning.
- S31 - status:OPEN - action:YES - Context popover in a feature chat - The spec defines the popover for Daily only. A feature chat also runs a pi session that compacts. - fix:State in the spec that a feature chat shows the Context line and the popover with no "Start a fresh context". Resume (canvas rule 13) covers a reset there. - why:`slash-review.md:236`; `canvas.json` note s1, rule 13.

- DailyContext S8: focus does not return to the trigger when the popover closes. Check the runtime for focus support, then add it.

# Ruling 2026-12-05 (Ulrich): /remind becomes /schedule
- One schedule capability with three surfaces: Daily slash command, agent tool, MCP tool.
- It schedules more than reminders ("everything in KanthorD"); the design agent finds the kinds from the engine.
- Daily's first message of each day shows today's schedule first.
- Protocol: Opus design (schedule-proposal.md) -> Opus review -> Sonnet build of SlashSchedule (replaces SlashRemind) -> Opus review -> fix pass.

# From slash-status-merged-review.md (2026-12-05)

- Spec Commands table and menu (`slash-review.md:171-191`): delete the `/since` row. Make `/status [target] [from=<when>]` the one row (S1, S3). Add a project chat column: default target is the project of the chat (S4). Rename the "Since" card to the window card of `/status`. Time grammar heading: "for `from=`".
- Spec worked examples: re-time 1 to 3 to 16:10 with the board values. Example 1 reads "7 of 13 nodes are completed. 0 run now. 2 are paused and 1 is blocked. All 3 are in Needs you.". Example 2 reads "Queue place 2 of 3" (B3). Example 4 becomes `/status from=12:00`: "2 nodes ended and 1 completed. 1 new item needs you." with the 14:20 and 15:05 decisions.
- Spec completion rows: add the `from=` row, the time rows and `from=last` (S3, S18).
- HANDOFF › Workbench Service: the chat record holds its scope (project or feature), so `/status` reads the default target and the outside check (S4).
- `canvas.json`: register SlashStatusMerged. Remove SlashStatus and SlashSince from `boards` and `order`.
- `SlashPlan.dc.html:242-245`: delete the `/since` row; use the S1 `/status` row. `SlashRemind.dc.html:174`: use the S1 `/status` row.
- `/remind` menu row: the board still shows `/remind <when> <text> · Remind you in Daily · planned` (board `:1088`). Replace it with the `/schedule` row when SlashSchedule lands.
- `Diary.dc.html:40-46`: today line per S16. Day metas: Mon 0, Tue 0, Wed 2, Thu 9, Fri 9 nodes completed (after B1). Thu drops "Rate limit on reset request completed"; that node completes Sat 02:55. Week 48 "38 nodes completed" cannot hold, because all projects hold 32 completed nodes, all completed this week.
- `DailyDay.dc.html:104-105`: the Fri 07:00 queue has "Merge × 4 · api-repo, infra, web-app". The board has 3 merges (infra, web-app) and a Blocked Rate limit on reset request, unblocked Fri 08:10. Use "Merge × 3 · infra, web-app" with "3 nodes completed", and add "Blocked · Rate limit on reset request · Attempt 2 opened with the change".
- `Main.dc.html:36`: the 07:00 summary "20 nodes ended and 11 completed" stays open from `review/cross-screen-todo.md:18`.
- DailyReport: "rebuilt 15:12" on this board against "rebuilt 08:41" on `DailyReport.dc.html:24`. Use one rebuild time per world clock.

# From slash-schedule-board-review.md (2026-12-05)

- Spec C.8 example and Section A S11 (`review/schedule-review.md:37`, `:246`): "1 run · 1 paused" becomes "0 run · 1 paused" after the 09:00 resume (B1).
- Spec C.2 (`review/schedule-review.md:132`): default reason "Scheduled on <day> <time> in <source chat>" (S9). Pause eligibility: the 8 engine states (S3).
- Spec C.3 or C.6: a project pause of a paused project, or a resume of an active project, ends as `ran` with "KanthorD changed nothing." (S4).
- Spec C.6 (`review/schedule-review.md:201`, `:218`): the agent approval card footer "Held from a Daily agent turn until you decide" (S5). Act missed text "KanthorD was not running at 09:00." (S23). Node resume confirm adds the pause cause (S20).
- Spec C.1 against C.6 (`review/schedule-review.md:112`, `:206`, `:219`): "starts no new claim" becomes "starts no new work". Apply it to `SlashStatus.dc.html` (`pauseConfirmText`, `:998`) (S17).
- Spec C.8 (`review/schedule-review.md:237-240`): summary body is the `/status from=last` window card (S1). Held items of earlier days list with their day (S22). Today rows end with the result word only (S19).
- `canvas.json:157-161`, `:251`: replace the SlashRemind entry with "SlashSchedule.dc.html", title "Daily · /schedule (planned)" (Spec C.10).
- `SlashStatus.dc.html:1176`: replace the `/remind` row with the `/schedule` row. `SlashStatus.dc.html:41` and `DailyContext.dc.html:46`: "Your schedule and Needs you stay."
- `SlashStatus.dc.html:27` shows the note "Opens Needs you in a side panel", and this board shows an inline panel. Pick one Needs you surface for every Daily board.
- `Main.dc.html:190-223` sums to 14 items, against 13 on every command board. `Main.dc.html:223` shows Symbolicate crash reports "Paused · turn budget", against `Available` in `SlashStatus.dc.html:360` and on this board.
- Open Section D items stay open: `Main.dc.html:101-104`, `:163`; `DailyContext.dc.html:171`; `DailyDay.dc.html:43`; `SlashPlan.dc.html:245`.
- Record the rulings of B1 to B3 and S3, S4, S17 on their owning pages under `docs/brainstorm/` when the Spec lands (CLAUDE.local.md "Sync brainstorm").
- Ruling (Aelita): visible text never says "claim"; Section C.1 wins over C.6. Use "starts work" / "picks up work".

# Ruling 2026-12-05 (Ulrich): Schedule pre-built page and chat scope
- A pre-built page "Schedule" manages every schedule item. Daily messages (Today card, list card, set cards) link to it.
- In a project or feature chat, /schedule items carry that project/feature context and link to the chat id. The chat lists only its own items.
- Build the page board (SchedulePage) with the same protocol. Apply the chat scope to SlashSchedule after its fix pass.

# From schedule-page-review.md (2026-12-05)

- `canvas.json`: no entry exists for the Page or the Chat board. Add "SchedulePage.dc.html", title "Pre-built page · schedule (planned)", beside DailyReport. Replace the SlashRemind entry with "SlashSchedule.dc.html", title "Daily · /schedule (planned)" (`canvas.json:13-19`, `:157-163`, `:251`).
- Pre-built page layout: `DailyReport.dc.html:20-24` has no Rail and only "Back to Daily". The Page has Rail and "Back to Daily". Pick one layout for every pre-built page. Rail needs no schedule entry.
- `SlashSchedule.dc.html:1197`: the not-run link "Open in Crash triage" goes to `MissionChat.dc.html`, the Passkey sign-in chat. Use `#`, as Rail does for Crash triage.
- `Main.dc.html:101-104`: the 09:00 reminder still holds the LA7 text and "Snooze to Mon". Use the Page item: "Reply to the Bakery client about the footer copy", "Set … in Bakery client › Site refresh", [Open the chat] [Done] [Snooze to 14:00], planned badge. Add the page link to the planned Today card at 08:05, which lists the S5 missed act.
- Needs you on `Main.dc.html` and the Chat board panel: a request decided on the Page reads "Scheduled · <time> · on the Schedule page" (S1).
- Spec (`review/schedule-review.md`): add a section C.12 "Schedule page" with the owner ruling of 2026-12-05. It holds the group order (S2), the rows, the buttons, the receipts (S1), the chat filter, "Ended in the last 7 days" (S10, S11) and the links. Add the L4 result fields (S12), `run_now` (S21) and `source_chat` as a chat ID (S22). C.6 "Open the chat" stays the label in Daily cards (S6).
- Spec C.4 (`review/schedule-review.md:190`): add the project chat: `status` with no target means the project of the chat, and an act needs a target in that project.
- `docs/brainstorm/`: no page names the schedule, the Page or the chat scope (`grep -rn "schedule_item" docs/brainstorm engine/docs/cli` finds nothing). Record the owner ruling of 2026-12-05 on the Workbench Service page when the Spec lands. Add HANDOFF items under Workbench Service: `workbench.schedule_item.list` takes an optional chat filter, and the dashboard route of the Schedule page (CLAUDE.local.md "Sync brainstorm").

# Ruling 2026-12-05 (Ulrich): Daily is multi-agent
- Daily runs one main agent, and the human can invoke other agents in Daily too.
- A single "Context N%" line and popover do not fit; the Daily views must show multiple agents.
- Protocol: Opus design (multi-agent-proposal.md) -> Opus review -> board builds -> Opus review -> fix passes.
- Hold the cross-screen pass on Daily boards until this redesign lands.

# From cross-screen-review-chats.md (2026-12-05)
- HANDOFF Mission Service (S7): an approved follow-up gets plan file `followup-<id>.md` (mission.md:632), with no `<feature-slug>--` prefix, so its node leaves the feature. Name the follow-up plan file with the feature prefix of its source node.
- Ruling (Aelita, B4): the feature chat last message is Sat 16:06. SlashStatus and SlashSchedule move their `from=last` feature-chat time from Wed 2 Dec 11:04 to Sat 5 Dec 16:06.

# From daily-agents-board-review.md (2026-12-05)

- X1 - status:OPEN - action:YES - `canvas.json` still holds `DailyContext.dc.html` - The entry at x 12540 keeps the title "Daily · context popover (planned)". Rules 5, 9 and 11 still know one agent. - fix:Apply the Section D `canvas.json` change after the builder pass: entry `DailyAgents.dc.html`, title "Daily · agents (planned)", and the new texts of rules 5, 9 and 11. - why:`canvas.json` boards `DailyContext.dc.html`, note `s1`; `MA:389`, `:398`.
- X2 - status:OPEN - action:YES - Sibling boards keep the old context trigger and the Daily handoff sender - `SlashStatus`, `SlashPlan` and `SlashSchedule` keep the context button. `DailyLens` and `DailyDay` keep the sender "Daily" on handoff cards. - fix:Apply the Section D list after the builder pass ends. - why:`SlashSchedule.dc.html:29-31`; `DailyLens.dc.html:60`; `DailyDay.dc.html:60`; `MA:385-397`.
- X3 - status:OPEN - action:YES - The daily scope of `Components.dc.html` needs two more parts - Section D lists the chip, the popover, the cards and the row. It omits the empty picker row. - fix:Add the row "No agent is enabled · Open the agents page" to the Section D Components item. - why:C.6 (`MA:204`); `MA:396`; S11.
- X4 - status:OPEN - action:YES - The link item of B7 does not name Daily - The Daily result card and the lens show the text of an invoked agent. A link in that text keeps its target. - fix:Add "the Daily result card and the lens" to the surfaces of the HANDOFF link item. - why:`docs/brainstorm/HANDOFF.md:158`; `wb.md:24`; S1.
- X5 - status:OPEN - action:YES - Rulings of this review need an owning page - S2, S3, S8 and S14 change spec text or a planned field. No page under `docs/brainstorm/` names the Daily thread yet. - fix:Put S2 and S3 into C.3 and C.9. Put S8 into the `workbench.daily.events` HANDOFF item of Section E. Record all of them in the "Daily thread" section of `wb.md` when the spec lands. - why:`MA:82` (S45), `:409`; `CLAUDE.local.md` "Sync brainstorm".

# Rulings 2026-12-05 (Ulrich): multi-agent calls and /schedule MCP
- Multi-agent: in the same chat, an agent can call another agent, and the human can call other agents. Applies to Daily and to project and feature chats.
  - Aelita assumption: an agent-to-agent call goes through the existing Workbench approval card with the exact call shown (untrusted text ruling). Ulrich can lift it.
  - The proposal's G6 (remove session tools from invoked sessions) is dropped; invoked sessions keep the create and message tools behind the approval.
  - Decision 3 (main agent daily@1) has no answer; the boards keep it as planned.
- /schedule: the MCP surface follows the KanthorD MCP design. No MCP server exists yet, so L5 (MCP) is postponed.
  - When it lands, it accepts no auth: KanthorD runs only on a private network and VPN. Outside requests still wait for a human approval in Daily.
  - The schedule_client token kind and the shared MCP module decisions are dropped for now.
  - Build order: L1 (reminder, Today card), L2 (status, repeat), L3 (agent tool). L4 timed acts keep the stored-identity question open until L4 starts.

# From rulings-addendum.md (2026-12-05), accepted by Aelita
- Agent calls go through one session-bound tool `workbench--chat--handoff` (approval) and `workbench--chat--result` (read of own callees). No session gets raw create/message/approve/abort/configure. Caller comes from the session, never from model input.
- Loop rule: a session cannot call an agent already in its call chain; refusal in the caller's lens only.
- swe@1 is no call target until audit B1 and L3-D38 land.
- Project chat agent assumed to be the Advisor (no rule names one today).
- L5 MCP postponed: outside-request texts removed from SlashSchedule and SchedulePage. When L5 lands with no auth: schedule_propose only (no schedule_get), proposed items only, client name is external text, at most 20 waiting requests. Record a Gateway exception at L5 start (gw.md:33, wsi.md:2394) per Ulrich's no-auth ruling.
- wb.md:15, :29, :49: an approved agent call is an act of the approving human.
- After the Section D fix pass: SlashSchedule outside-request removals (Section D builder owns SlashSchedule now).

## Pending canvas layout (Ulrich, 2026-12-05)
- After the current edits: group on the canvas, side by side, because they share context and UI: "Daily · today, Needs you, diary" (Main), "Daily · one past day opened from the diary" (DailyDay), "Daily and chats · /status [target] [from=<when>]" (SlashStatus). Do it in the next publish that touches canvas.json.
