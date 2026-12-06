# Review: edit a schedule item, and the call to action at the due time

Date: 2026-12-05. Reviewer: Aelita (review sub-agent). Read only, except this file.

Subject: `review/schedule-edit-due-proposal.md`.

Base:

- Boards in `scratchpad/kd-ui/project/` as of 20:52.
- Brainstorm worktree `.dev/handoff-ui-preview-2` at `b1f2c803`. That commit is the head of PR #492, and the worktree holds no local change.
- `review/lens-removal-proposal.md`.

Ruling applied: Ulrich ruled B.7 on 2026-12-05. An open schedule item counts in Needs you. It is a row under "Holds nothing", and it counts in the pill. This review treats that ruling as settled.

Harness facts:

- These harnesses pass today with 0 fails and 0 missing: `node h_cron.js`, `h_tabs.js`, `h_da.js`, `h_main.js`, `h_rev.js`, and `node harness.js kd-ui/project/SchedulePage.dc.html`.
- `sched_script.js` and `sched_tpl.html` are equal to the script and the template of `SlashSchedule.dc.html` today.
- Each check of D (S1 to S13, P1 to P4, M1 to M3, A1, K1, K2) fails on today's boards. Example: S8 finds no Edit on the fired card and reads pill 13. P4 finds no Edit on r1. M1 reads 14. S13 finds `Editing the` at `SlashSchedule.dc.html:1574`.

## Findings

- B1 - status:OPEN - action:YES - Count at 16:10 breaks under the B.7 ruling - B.7 says that "no board at 16:10 that shows the Daily pill seeds an open schedule item". It calls the Schedule page "a separate preview state". But the default seed of `SchedulePage` is "Busy week" at the world clock Sat 5 Dec 16:10. That seed holds three open items: m1 (missed act, `state: 'open'`), r6 (open Fri run, `lastOpen`) and r1 (open Reminder). They are the same three items that C.4 adds to Main as sr1, sr6 and sm1. Under the ruling, the world count at 16:10 is 13 + 3 = 16. That breaks the settled "Needs you 13 at 16:10". The Schedule page shows no pill, but the world count is the same - fix:Close the three items before 16:10 in the "Busy week" seed, so that the seed follows the Main story of 09:13. r1 goes to Completed with `result: { code: 'done', at: 09:13 }`. m1 goes to Completed as `ran` at 09:14. r6 keeps no `lastOpen`. Add the preview "Sat 09:12" (key `morning`, clock `stamp(5, 9, 12)`) with today's open seed, and run P1 to P4 on it. Update `h_tabs.js` "Ongoing · 13" to the new count. Alternative: keep the items open, and split the 13 at 16:10 into 10 engine rows and 3 schedule rows on every board (SlashSchedule `needRows` and `needsCount`, SlashStatus, SlashPlan, MissionChat, DailyAgents `baseNeeds`). That alternative changes more than one component - why:`SchedulePage.dc.html:150` (`this.seed('busy')`), `:297-299` (m1, r6, r1 open), `:319` (clock `stamp(5, 16, 10)`); proposal B.7 lines 172 and 175; `DailyAgents.dc.html:297` (`baseNeeds = 13`)

- B2 - status:OPEN - action:YES - Main 07:00 count text ignores the carried run - Under the ruling, the Fri 08:45 run of "Check the LA7 run" (C.6 carries it to Sat) is open at 07:00 Sat. The 07:00 summary still reads "14 items need you". The correct count at 07:00 is 15, because m1 fires at 07:50 and sr1 at 09:00. The pending `h_status.js` check M1c/M1d also asserts "14 items need you" and "Needs you · 14" at 08:05. At 08:05 the count is 16 (14 + the carried run + m1) - fix:In C.4, change the `Main.dc.html` line 67 text to "15 items need you." Add to C a line that `h_status.js` M1c and M1d expect 16 at 08:05 (14 engine items, the carried run and m1). If the daily status card of the pending Main rework lands, its headline reads "16 items need you" - why:`Main.dc.html:67`; `h_status.js:63-64`; proposal C.6 line 258

- B3 - status:OPEN - action:YES - Fri "Not run" act has no closing decision - B.1 makes "Act, not run" `open` until a human acts. On Fri 4 Dec, DailyDay shows "Resume Crash list screen · Not run · 09:00" with no receipt. SchedulePage e3 shows the same item `ended` with result `not_run`, with no human decision. Under B.1 and B.4, e3 is still open, carries to Sat, and is a fourth open item at 16:10. The proposal also does not say which result the Completed tab shows after Done closes an open act - fix:Add to C.6 a receipt "Done · 09:05" on the DailyDay 09:00 act entry. In C.3, set e3 to `result: { code: 'done', at: stamp(4, 9, 5) }`, and keep `found` and `expected` so that the reason line stays. Add to B.6 and E.1: "Done on an open item ends it with the result Done. The Completed row keeps the cause of the fire." - why:`DailyDay.dc.html:70-72`; `SchedulePage.dc.html:310` (e3), `:525` (the `not_run` reason); `SlashSchedule.dc.html:1158` (a one-off not-run act goes to `open`); proposal B.1 line 122

- B4 - status:OPEN - action:YES - Needs you misses each open repeat run - A repeat item never takes state `open`. It stays `scheduled`, and `last.open` marks its open run (impl record L2; SlashSchedule `fireEvent` sets `state = 'open'` only `if (!item.repeat)`; SchedulePage r6 is `scheduled` with `lastOpen`). Three texts are wrong. A.2 lists the row "Reminder | `open`, repeat". B.2 says "Needs you lists each `open` item". E.2 says "Needs you reads the `open` items of `workbench.schedule_item.list`". With these texts, sr6 and the S12 run drop out of Needs you. C.2 `needsCount` counts `occIsOpen`, so the board and the page do not agree. Also, `.done` on a repeat run has no field for `at` and `place`, because `last` holds only `{ due_at, code, open }`. But the receipts of the other places read `result.place` - fix:In A.2, change the row to "Reminder | `scheduled` with an open run, repeat". In B.2 and E.2, write: "Needs you reads each item with state `open` or with `last.open`." In E.2, change the L2 record to `last: { due_at, code, open, at, place }`, and add: "`.done` on a repeat run writes `last.code`, `last.at` and `last.place` and clears `last.open`. The item stays `scheduled`." - why:`workbench-service.impl.md:154,157`; `SlashSchedule.dc.html:1131-1132,795-797`; `SchedulePage.dc.html:298,396`; proposal lines 37, 131, 406

- B5 - status:OPEN - action:YES - Concurrency check loses an edit of the text - `expected: { due_at, state }` does not catch a second tab that changes only the text or the Status target. Both tabs keep `due_at` and `state` the same, so the later Save overwrites the earlier one with no refusal. A.7 claims that the check "covers ... an edit in a second tab", and that claim is false - fix:Add `revision` (integer, +1 on each write) to the L1 record. Send `expected: { revision }`, and refuse 409 `workbench.schedule_item.changed` on a mismatch. Readers of `revision`: the update check. The form keeps its values after a refusal and takes the new `revision`. Change A.7, E.2 (record, `.update`, check 8 and check 9) and C.3 (`saveEdit` compares a board `rev`). Alternative: send each editable value in `expected` (`due_at`, `state`, `text`, `target`, `repeat`), with no new column - why:proposal A.7 lines 99-100; E.2 line 401; `workbench-service.impl.md:153`

- B6 - status:OPEN - action:YES - Components board throws on the two new rows - The Components board reads `home[r[0]][0]` for each row. C.7 adds "Schedule item form" and "Fired schedule item" with no `home` entry, so `renderVals` throws a TypeError and the board renders nothing. K1 does not detect this, because it only reads the file text - fix:In C.7, add `'Schedule item form': ['daily', 'Daily, Slash schedule, Schedule page, Daily agents']` and `'Fired schedule item': ['daily', 'Daily, Slash schedule, Schedule page']` to `home`. Make K1 call `renderVals()` with `scope: 'daily'` and check that the result holds both names - why:`Components.dc.html:101-113`

- B7 - status:OPEN - action:YES - Three boards have no time parser for the form - A.2 says that When "accepts the local grammar of `/schedule`", with the `/schedule` refusals. Only `SlashSchedule` holds `parseWhen`, `whenError` and `parseClock`. `SchedulePage` holds the cron helpers but no parser. `DailyAgents` and `Main` hold none. C.3, C.4 and C.5 say only "Add the C.1 methods", so P2, P3 and A1 cannot pass as written - fix:In C.3 and C.5, copy the source of `parseClock`, `parseWhen`, `whenError` and the refusal constants from `SlashSchedule` without a change. In C.4, do the same, or drop Edit from the Main 09:00 card. Add a check K3 to `h_edit_due.js`: `C.prototype.parseWhen.toString()` is equal across each board that renders the form - why:`SlashSchedule.dc.html:244-249,336,490-547`; `grep -c parseWhen` gives 0 for SchedulePage, DailyAgents and Main; proposal C.3 line 235, C.5 line 253

- B8 - status:OPEN - action:YES - Regression section claims that broken checks pass - C.2 deletes `edit`, `submitEdit`, `editError` and the chip. Then `h_cron.js` fails, because lines 56-66 assert the composer edit round trip and `state.editError`, and lines 96-97 assert `state.input` after Edit. `h_rev.js` fails too: line 5 asserts pill 12 for "day" (S11 makes it 13), and lines 34 and 36 assert the composer edit and `hasEditError`. `h_ui.js` lines 15 and 18 call `edit()` and read `chipText`. D says that `h_cron.js` keeps 0 fails, and D omits `h_rev.js` - fix:In D Regression, add: "Rewrite `h_cron.js` lines 56-66 and 96-97 as form checks: the When value `cron \"30 8 * * 1,3,5\"` comes back without a change, and a shortcut stays a shortcut. Rewrite `h_rev.js` line 5 to 'Needs you · 13', and lines 34 and 36 to `openEdit` and `saveEdit`. Delete the `edit()` lines of `h_ui.js`." Then run `node h_rev.js` with the other regression harnesses - why:`h_cron.js:56-66,96-97`; `h_rev.js:5,34,36`; `h_ui.js:15,18`; proposal line 332

- B9 - status:OPEN - action:YES - Pages do not record Ulrich's ruling - B.7 still asks Ulrich to decide. E.1 records only "Decided 2026-12-05 by Aelita". Canvas rule 14 still says "every item that waits for the human, read from the engine", and C.8 appends text but keeps "read from the engine". A schedule item comes from the Workbench store, not from the engine - fix:Replace B.7's "Decision for Ulrich" block with: "Ruled 2026-12-05 by Ulrich: an open schedule item counts in Needs you. It is a row under Holds nothing, and it counts in the pill." In E.1, add that line as a separate bullet before the "Decided ... by Aelita" bullet. In the "### Due item" subsection, write "Ruled 2026-12-05 by Ulrich: each open item is an item of Needs you." In C.8 rule 14, change "read from the engine" to "read from the engine and the schedule" - why:proposal lines 177-180, 341, 364; `canvas.json` `notes.s1` rule 14; CLAUDE.local.md "Record each decision on its owning page"

- S1 - status:OPEN - action:YES - `role="group"` on `<form>` is not valid - ARIA in HTML permits only `search`, `none` and `presentation` on `<form>`. C.1 and A.8 put `role="group"` on the form, and S13 asserts it. The check then fixes markup that does not conform - fix:Use `<form aria-label="...">` with no role. Because E4 permits at most one open form, the page holds at most one form landmark. In S13, assert `<form aria-label="{{` and no `role="group"` - why:proposal A.8 line 106, C.1 line 214, S13 line 306

- S2 - status:OPEN - action:YES - One `invalid` value for three fields - C.1 has one `invalid` string. A.4 sets `aria-invalid="true"` only on the field with the refusal. Also, the What and Status of fields have no `aria-describedby` that names the error line - fix:In C.1, replace `invalid` with `textInvalid`, `targetInvalid` and `whenInvalid`. Give the error line an id `edit-error-<item id>`. Give each invalid field `aria-describedby` that names the error line. In S4, assert `whenInvalid === 'true'` for `25:00` and `textInvalid === 'true'` for an empty What - why:proposal A.4 line 79, A.8 line 108, C.1 line 208, S4 line 297

- S3 - status:OPEN - action:YES - No focus target after a save that closes a fired card - A.5 returns focus to "the Edit button of the same card". After Save on an open one-off, the fired card closes ("Changed to ...") and has no button, so focus has no target - fix:Add to A.5: "When the card or the row has no Edit button after Save, focus moves to its receipt. The receipt has `tabindex=\"-1\"`." - why:proposal A.5 lines 86, 89; `SlashSchedule.dc.html:1332` (`if (occ.closed) return []`)

- S4 - status:OPEN - action:YES - Live preview speaks each partial refusal - A.3 updates the `aria-live="polite"` preview "at each change of a field", and a refusal replaces the preview. Each keystroke of `1` or `14:` then speaks a refusal such as "“1” is not a time." - fix:In A.3, write: "The preview updates at each change. A refusal shows in the preview only on Save or when the field loses focus." - why:proposal A.3 lines 50, 56

- S5 - status:OPEN - action:YES - A "changed" refusal can loop - After a 409 `changed`, the form takes the new state and invites a second Save. If the new state is `ended` (Done or Cancel in a second place), the second Save gets 409 `not_editable`. A.4 shows no text for that refusal - fix:Add to A.4 and A.7: "When the new state is `ended`, the form closes and the card shows its receipt. Focus moves to the receipt." - why:proposal A.4 line 80, E.2 line 403

- S6 - status:OPEN - action:YES - A change of only the text moves an open item - For an `open` one-off due 09:00, `resolvedWhen` fills When with `09:00`. At 09:01 that value resolves to tomorrow 09:00. A change of only the text then moves the item one day and closes the open run as "Changed to ...". The human did not ask for that - fix:Add to A.5: "The client sends `at` or `cron` only when the When field changed. Save of an open one-off with no change of When changes the text and keeps the run open." - why:`SlashSchedule.dc.html:548-552` (`gap <= 0` returns the bare clock); proposal A.2 line 36

- S7 - status:OPEN - action:YES - No owner for the resolution of the Status target - A.2 resolves Status of "with the `/status` resolver", and A.4 has the refusal "outside <chat name>". The `/status` resolver runs in the command handler on the server. E.2 `.update { target? }` does not say if the client sends text or an identity - fix:In E.2, write: "`target` is the text of the field. The server resolves it with the `/status` resolver in the scope of `source_chat`, and it answers a refusal with 400 `workbench.schedule_item.invalid`." - why:`workbench-service.md:150`; `workbench-service.impl.md:161`; proposal line 401

- S8 - status:OPEN - action:YES - No parser rule for the "past time" refusal - A.4 lists "This time is past. Pick a later time." as a server refusal. The parser rules (impl:161, 178) refuse only more than 30 days ahead. Neither E.2 nor the unit test line names a past instant - fix:In E.2, add to the `.update` bullet: "The parser refuses an `at=` instant that is not in the future." Add "a past `at=`" to the unit tests of the Workbench schedule module - why:`workbench-service.impl.md:161,189`; proposal line 77

- S9 - status:OPEN - action:YES - A missed act offers different acts per place - B.3 gives the `/schedule` list Open row [Done] for a missed act. Every other place gives [Run now] [Cancel], and Done and Cancel give different results - fix:In B.3, set the `/schedule` list Open row for "Act missed" to [Run now] [Cancel] - why:proposal B.3 lines 141-145

- S10 - status:OPEN - action:YES - SlashSchedule panel does not match the ruling and B.2 - C.2 adds a group "Schedule · <n>". The ruling places the row under "Holds nothing". The SlashSchedule panel groups by project, and the sample Reminder is a Daily item with no project. S10 expects "... · Daily · due 09:00", but B.2 says that the sub line shows "since <time>" - fix:In C.2, count each open item of a project chat in its project line, and add the line "Daily · <n> · Reminder <n>" for Daily items. Use "since 09:00" in the S10 row text - why:`SlashSchedule.dc.html:652-658`; proposal B.2 line 132, C.2 line 227, S10 line 303

- S11 - status:OPEN - action:YES - Operation name and wrong source in Components text - The new "Schedule item form" row has the acts value `'update'`, which is an operation name. Other rows use act words (`'edit, cancel'`). The "Needs you" row purpose still says "read from the engine" - fix:Set the acts value to `'save, stop editing'`. Change the "Needs you" purpose to "... read from the engine and the schedule at render time." - why:`Components.dc.html:77,92`; proposal C.7 line 265; settled rule "no operation names in visible text"

- S12 - status:OPEN - action:YES - Overlap with the lens builder on Main - The builder already applied lens C.7 to the Main 09:00 card. Its "Open the chat" link holds `data-nav="chat" data-board="none"`. C.4 replaces that markup with data `reminderButtons`. Lens C.7 also adds `id="needs-<item id>"` and `from=` to each Needs you row and each chat link - fix:Run C.4 after the builder ends. Add to C.4: "Each `reminderButtons` link keeps `data-nav=\"chat\"` and `data-board=\"none\"`. sr1, sr6 and sm1 get the lens C.7 row id and chat link attributes." - why:`Main.dc.html:153`; lens-removal-proposal C.7

- S13 - status:OPEN - action:YES - Line references do not match current files - SchedulePage: `buttonsOf` is at 446 (not 401), `resolvedWhen` at 365 (not 324), `commandOf` at 374 (not 333), `row()` at 482 (not 433). The Components "Needs you" row is at 92 (not 96). DailyAgents has no hint text for "approvals" near line 426; its scenario entry is line 404 with no hint. Main `this.items` starts at 235. `DailyReport.dc.html` still exists, although the base note says that it is deleted - fix:Change each reference to a symbol name in place of a line number. Delete the DailyAgents hint bullet - why:`SchedulePage.dc.html:365,374,446,482`; `Components.dc.html:92`; `DailyAgents.dc.html:404`; `ls kd-ui/project`

- S14 - status:OPEN - action:YES - Harness steps are not exact - `h_scn.js` takes `Component` from `h_run.js`, and `h_run.js` reads `sched_script.js` and `sched_tpl.html` by a relative path. To "switch h_scn to h_core.load", change `h_run.js` lines 4-6. That change also moves `h_cron`, `h_rev`, `h_gram`, `h_page` and the other harnesses that require `h_scn`. K2 says `json.load`, which is Python, but the harness is node - fix:In D, write: "Change `h_run.js` lines 4-6 to read the script and the template of `kd-ui/project/SlashSchedule.dc.html` with absolute paths. K2 uses `JSON.parse(fs.readFileSync(...))`." - why:`h_run.js:4-6`; `h_scn.js:1-2`; proposal D line 288, K2 line 328

- S15 - status:OPEN - action:YES - Repeat to one-off with an open run - A.2 lets a repeat become a one-off (L2), and A.3 keeps the open run open. Then a one-off item has `last.open` and later its own `open` state. No rule says which open run wins - fix:Add to A.2: "A change from a repeat to a one-off keeps the open run in `last`. When the one-off fires, the B.4 rule replaces that run." - why:proposal A.2 line 44, A.3 line 55, B.4 line 155

- S16 - status:OPEN - action:YES - Rule 15 says that each item lives on a project - Rule 15 starts "An item that needs the human lives on the project". A Daily Reminder has no project (B.2). The C.8 text keeps that opening sentence - fix:Append to the rule 15 text in C.8: "A Daily schedule item has no project and shows under the filter All." - why:`canvas.json` `notes.s1` rule 15; proposal B.2 line 133

- S17 - status:OPEN - action:NO - Inline form in five places - The five places are the surfaces that show Edit today (set card, agent card, list row, Schedule page row) plus the fired card. The fired card needs Edit, because Snooze offers one fixed time. The Schedule page has no composer, so the composer path cannot serve it. One shared form contract (C.1) is the smallest design that covers each surface. B.8 puts the agent card at L3, so the form grows in layers - fix:No change. B7 covers the parser copies - why:`SchedulePage.dc.html:463` (Edit is a link to another board); `DailyAgents.dc.html:1117-1118`; proposal E1, E3, B.8

- S18 - status:OPEN - action:NO - Snooze, repeat-run and carry rules - The snooze rule (14:00 before 14:00, else 09:00 the next day) matches `snoozeTarget` on both boards and impl:166. "No Snooze on a repeat run" follows from one `due_at` per item. The "next run replaces the open run" rule matches `fireEvent` (it sets `openOcc` to the new occ) and impl:164. The carry rule matches rule 14 and `openDaily`. The PR #492 anchors for each E edit exist (`workbench-service.md:189,206`; impl:153,156,158,167,191; vocabulary:43; HANDOFF:198). The HANDOFF:198 edit does not overlap the lens C.12 edit of the same line - fix:No change - why:`SlashSchedule.dc.html:993-997,1104,1121-1133`; `SchedulePage.dc.html:379-383`; `workbench-service.impl.md:164,166`

## Verdict

NOT READY. Nine blockers stay open: B1 to B9. B1 to B3 make the world counts disagree under Ulrich's B.7 ruling. B4 and B5 are correctness gaps in the store contract. B6 to B8 stop the boards or the regression harnesses from passing. B9 leaves the ruling unrecorded.

## Revision 2 review

Date: 2026-12-06. Subject: `review/schedule-edit-due-proposal.md`, revision 2 (modified 04:28).

Base:

- Boards after the lens build (DailyHandoff, AgentSession, link marks).
- `review/status-components-proposal.md` as of Dec 5 21:04. It is still in revision, so this review flags only hard conflicts with it.
- PR #492 head `b1f2c803`.

Each line reference of revision 2 matches the current files. I checked SlashSchedule 904, 911, 944, 661, 1123, 1330, 1388, 1574 and 214. I also checked SchedulePage 448, 465, 482, 367, 376, 319 and 548, DailyAgents 989-992, Main 62, 67, 135, 151 and 235, DailyDay 36, 59 and 70-72, and Diary 41.

I recomputed P0. The result is "Ongoing · 11", "Completed · 7", and the chips `Ran,Done,Done,Done,Done,Posted,Canceled`. This holds for the seed as written, but see B10.

### Verification of the first review

- B1 - status:FIXED - action:YES - Count at 16:10 - The "Busy week" seed closes r1, m1 and the Fri run of r6. The preview "Sat 09:12" keeps the open rows. B.7 gives 15 at 07:00, 16 at 08:05, 17 at 09:12 and 13 at 16:10. The m1 result breaks the 16:10 node state (B10) - fix:See B10 - why:proposal B.7 lines 200-201, C.3 lines 264-271
- B2 - status:FIXED - action:YES - Main 07:00 count text - It now reads "15 items need you". The values for `h_status.js` are 16 items, with 13 of them new - fix:none - why:proposal C.4 lines 292, 298
- B3 - status:FIXED - action:YES - Fri "Not run" act - DailyDay gets "Done · 09:05", e3 gets the result `done` with `found` and `expected`, and B.6 and E.1 keep the cause of the fire - fix:none - why:proposal B.6 line 193, C.3 line 268, C.6 line 309
- B4 - status:FIXED - action:YES - Repeat runs in Needs you - A.2, B.2, B.6 and E.2 now read `open` or `last.open`. `last` holds `at` and `place` - fix:none - why:proposal lines 56, 154, 461, 486-488
- B5 - status:FIXED - action:YES - Concurrency - The proposal adds `revision`, and E.2 checks 7 to 9 use it - fix:none - why:proposal A.7, E.2 lines 460, 479-483
- B6 - status:FIXED - action:YES - Components `home` - The proposal adds both entries, and K1 calls `renderVals()` - fix:none - why:proposal C.7 line 319, K1 line 389
- B7 - status:FIXED - action:YES - Parser on three boards - C.1 names a parser copy, and K3 compares the copies. S19 covers a gap that stays in the copy list - fix:See S19 - why:proposal C.1 line 219, K3 line 391
- B8 - status:OPEN - action:YES - Regression list is still incomplete - The listed rewrites leave these breaks:
  - `h_tabs.js` line 28 expects the groups `Open,Today,Next 7 days,Later` on "Busy week", but P0 removes "Open".
  - `h_tabs.js` lines 92 and 94 read the `title` and the "Opens Daily with ..." `aria` of the Edit link, and C.3 deletes both.
  - `h_rev.js` line 39 presses "Show status", and C.2 deletes that button.
  - `h_cron.js` lines 104-108 call `c.edit('i1')` and `submit()` on the agent card.
  - `h_ui.js` calls `edit()` on lines 14, 19, 20, 22 and 24, and also calls `onChipRemove`, not only on lines 15-18.
  - fix:In D Regression, add these rewrites:
    - `h_tabs.js` line 28: `Today,Next 7 days,Later` for "Busy week", plus an extra check on `morning` for `Open,Today,Next 7 days,Later`.
    - `h_tabs.js` lines 92 and 94: open the form, and check `form.when === 'cron "30 8 * * 1,3,5"'` and `'every weekday 08:30'`.
    - `h_rev.js` line 39: read the status card that the fire posts (B11).
    - `h_cron.js` lines 104-108: use `openEdit` and `saveEdit` with `cron "0 9 * * 1-5"`.
    - `h_ui.js`: delete lines 14-24.
  - why:`h_tabs.js:28,92,94`; `h_rev.js:39`; `h_cron.js:104-108`; `h_ui.js:14-24`
- B9 - status:FIXED - action:YES - Ruling recorded - B.7, E.1 (two bullets), the Due item and C.8 rule 14 hold the ruling - fix:none - why:proposal lines 197, 413, 437, 328
- S1 to S16 - status:FIXED - action:YES - Each suggestion is in the text:
  - S1: the form has `aria-label` and no `role`.
  - S2: one `*Invalid` value per field, and `errorId`.
  - S3: focus moves to the receipt.
  - S4: a refusal shows only on Save or blur.
  - S5: the form closes when the item ended.
  - S6: the time goes to the server only when it changed, and S9 has a second fixture for it.
  - S7: the server resolves the Status target.
  - S8: the parser refuses a past `at=`.
  - S9: the list Open row offers [Run now] [Cancel].
  - S10: the line "Daily · 1 · Reminder 1" and the word "since".
  - S11: the acts value is "save, stop editing".
  - S12: the lens marks stay.
  - S13: each reference names its symbol.
  - S14: the `h_run.js` change and `JSON.parse`.
  - S15: the repeat-to-one-off rule.
  - S16: the rule 15 sentence about the filter All.
  - fix:none - why:proposal A.2 to A.8, B.3, C.1 to C.8, D

### New findings

- B10 - status:OPEN - action:YES - m1 "Ran" at 09:14 breaks the node state at 16:10 - C.3 closes m1 with `result: { code: 'ran', at: 09:14 }`, so Crash detail screen goes to Available at 09:14. At 16:10, three places still show it as Paused: `SlashStatus` (nodes table and timeline "Sat 01:40|Crash detail screen|Paused"), `SlashSchedule` nodes, and Main's engine row `p`, "Paused · environment × 2". The engine rows that make the 13 at 16:10 also count it - fix:Close m1 with Cancel. In C.3, set `result: { code: 'canceled', at: stamp(5, 9, 14) }` and keep `note` and `cause`. In B.7, change "m1 Run now at 09:14" to "m1 Cancel at 09:14". In P0 and the `h_tabs.js` line 45 rewrite, the chips become `Canceled,Done,Done,Done,Done,Posted,Canceled`. Main's sm1 keeps [Run now] [Cancel] - why:`SlashStatus.dc.html:381,455`; `SlashSchedule.dc.html:269`; `Main.dc.html:243`; proposal C.3 line 266, B.7 line 200

- B11 - status:OPEN - action:YES - A fired Status on SlashSchedule posts nothing - C.2 deletes [Show status] and says that "the status design owns the post of the status group". But `status-components-proposal.md` E changes Main, SlashStatus, DailyDay, MissionChat, Components and canvas, and not `SlashSchedule`. After C.2, a fired Status posts only its title card. The Today's schedule row in S14 says "posted below", but nothing is below it, and the human cannot read the status. B.1 says that the group posts at once - fix:In C.2, at each fire of type `status`, `fireEvent` feeds one `statusCard` turn. Reuse the turn kind of `showStatus`, with no `cmd` and the sender rest "<time> · scheduled status · <scope>". For a held occ, `openDaily` feeds that turn after the Today card. Add to S14: "The turn after the Today card is a status card of Acme Mobile." Rewrite `h_rev.js` line 39 to read that card - why:`SlashSchedule.dc.html:1135-1138` (status fire), `:1041` (`showStatus`), `:1333` (Show status); status-components-proposal E.1-E.6; proposal B.1 line 143, C.2 line 253, S14 line 366

- B12 - status:OPEN - action:YES - Hard conflict with the status design: is the Needs you count a snapshot or live? - The status proposal makes a status group "a snapshot with its time". Its E.1 also moves Main's existing Needs you section into the 08:05 daily status. C.4 keeps that section live: "The count reads 17 at 09:12", and M1 and M2 need the sr1 row, which comes at 09:00. In the same C.4, M1d expects "Needs you · 16" after the 08:05 sender. Both rules cannot hold for one section - fix:I recommend one rule for both designers. The headline keeps the snapshot count: "16 items need you, 13 of them new" at 08:05. The Needs you component renders live from the store, because rule 15 closes an item in each place. Then M1d expects "Needs you · 17" at the board time 09:12. Alternative: a snapshot component of 16 at 08:05 with no sr1, plus a separate live Needs you on Main. That alternative puts one fact in two components, against status rule D "one fact, one component". The coordinator rules this, because it changes both proposals - why:status-components-proposal lines 117-119, line 183 ("A status card is a snapshot with its time"); proposal C.4 lines 291, 298; M1 and M2 lines 379-380

- S19 - status:OPEN - action:YES - Parser copy list is not complete - `parseWhen` and `parseCronWhen` call `dk`, `dayStart`, `dayKeys`, `monthKeys`, `rules`, `nextOccurrence`, `repeatCommand`, `hour`, `minute`, `dayMs`, `horizon`, `parseCron`, `cronRuns` and `utcPattern`. SchedulePage lacks `dk`, `dayStart`, `rules` and `horizon`. DailyAgents and Main lack all of them. A copy of only the listed methods throws at the first Save, and K3 still passes. The option "or they refuse `every` and `cron` with 'A repeat comes with L2 of the schedule.'" adds a refusal text that A.4 and the spec do not hold. It also conflicts with "copy without change" - fix:In C.1, name the full set: the methods and the constants above, plus `cronRuns` and `utcPattern` with their helpers. Delete the "or ... L2 text" option. In K3, compare `parseWhen`, `parseCronWhen` and `whenError` - why:`SlashSchedule.dc.html:241-252,332-333,476-547`; `SchedulePage.dc.html:131-136,180,212,289`; proposal C.1 line 219

- S20 - status:OPEN - action:YES - `item.rev` on SlashSchedule has no start value and no reader - C.2 adds `item.rev += 1`, but `newItem` sets no `rev`, so the value becomes `NaN`. No SlashSchedule check reads it, because the concurrency preview is on SchedulePage only - fix:Delete `item.rev += 1` from C.2 (no reader, no record) - why:`SlashSchedule.dc.html:677`; proposal C.2 line 244

- S21 - status:OPEN - action:YES - Fri day summary becomes false - After C.6, Fri holds the open 08:45 run and the 09:05 decision. The text "What happened: ... Needs you held 9 items, all decided by 08:20." is then wrong. Diary already counts 2 carried items (Add recovery codes and the LA7 run) - fix:In C.6, change the DailyDay "What happened" text to "Needs you held 12 items. 10 were decided, and 2 carry to Sat 5 Dec." Keep the 07:00 card "Needs you · 9 items · all decided by 08:20", because it is the morning queue - why:`DailyDay.dc.html:34,36`; proposal C.6 lines 308-311

- S22 - status:OPEN - action:YES - Changes that the status revision must make - The status text of Dec 5 21:04 conflicts with the ruling and with section 0.2 in these places:
  - D line 97 and G.1 line 263 say "An open schedule item shows only in Today's schedule".
  - C line 84 lists a held Status as a row only, with no group posted below.
  - E.1, F M1 and the G.3 example say "14 items need you, 12 of them new" and "Needs you · 14", with "and 1 more" after 10 rows.
  - With sm1 and sr6 at 08:05, the values are 16 items, 13 new, the filter options "All · 16", "Acme Mobile · 5" and "KanthorD · 2", and "and 3 more" (13 rows).
  - fix:Give these values to the status designer. Add the "and 3 more" value to the C.4 paragraph "Values for the status design". This proposal needs no other change - why:status-components-proposal lines 84, 97, 117-119, 211, 263, 338; proposal 0.2 lines 34-37, C.4 line 298

### Revision 2 verdict

NOT READY.

- B8 stays open in part.
- B10 and B11 are new errors in the board changes.
- B12 is a hard conflict with the status design, and the coordinator must rule it.

All other blockers and suggestions of the first review are fixed. The brainstorm text of E matches PR #492. After B8, B10, B11, B12 and S19 to S22 are fixed, I expect READY.

## Revision 3 review

Date: 2026-12-06. Subject: `review/schedule-edit-due-proposal.md`, revision 3 (04:35), plus the S26 update.

Base:

- The boards after the lens build.
- `review/status-components-proposal.md` of 04:36.
- PR #492 head `b1f2c803`, unchanged. The HANDOFF:198 target text "the summary card after the Today card and the edit mode of `/schedule`." is present once.

How I checked:

- Parser closure: a script (`scratchpad/closure.js`) walks `this.<member>` from `parseWhen`, `parseCronWhen`, `whenError` and the preview methods on SlashSchedule. The closure equals the C.1 list.
- Name clashes: a second script (`scratchpad/clash.js`) finds one: SchedulePage `dayOf` differs in source (it uses `dows`/`mons`) but gives the same output. DailyAgents and Main have no clash.
- P0 chips: I recomputed them as `Canceled,Done,Done,Done,Done,Posted,Canceled`.

### Verification of the revision 2 review

- B8 - status:OPEN - action:YES - Two more harness breaks - Revision 3 adds each break that the revision 2 review named, but C.2 also breaks two lines that no list names:
  - `h_rev.js` line 5 also asserts `/0 run · 1 paused · 1 blocked/` on the "day" dump. Only the Today's schedule Status row holds that text ("08:30 · Status · Acme Mobile · read 10:12 · 7 of 13 completed · 0 run · 1 paused · 1 blocked"), and C.2 changes that row to "posted below".
  - `h_cron.js` line 84 asserts two turns of kind `fired` after the "repeat" Jump. C.2 replaces the fired Status title card with a `statusCard` turn.
  - fix:In D Regression, add two rewrites. `h_rev.js` line 5: the "B1 counts" assert reads the auto-posted status card ("1 is paused and 1 is blocked"). `h_cron.js` line 84: two turns of kind `statusCard` with `scheduled: true` - why:`h_rev.js:5`; `h_cron.js:83-84`; `node -e` dump of `mk('day')` after Jump; proposal C.2 lines 266-269
- B10 - status:FIXED - action:YES - m1 closes with Cancel at 09:14, so Crash detail screen stays Paused at 16:10. P0 and the `h_tabs.js` line 45 rewrite give `Canceled,Done,Done,Done,Done,Posted,Canceled` - fix:none - why:proposal B.7 line 208, P0 line 393
- B11 - status:FIXED - action:YES - A fired Status feeds a `statusCard` turn with "scheduled status", and a held Status feeds it at the open. S14 checks the card, and `h_rev.js` line 39 reads it. B13 flags the place of the held card - fix:none - why:proposal C.2 lines 266-268, S14 line 388
- B12 - status:FIXED - action:YES - Section 0.2, B.7, C.4, M1 and M2 hold the decision: the headline is a snapshot (16 at 08:05), the Needs you component of the latest group is live (17 at 09:12, "and 4 more"), and Main holds no second list. Older group rows use `s<HHMM>-<id>`. The status proposal of 04:36 holds the same values: lines 25, 98-101, 145-146 and 158, and checks M3a, M4 and M5 - fix:none - why:proposal lines 40-45, 312-318; status-components-proposal lines 98-101, 146, 226-227, 243
- S19 - status:FIXED - action:YES - The C.1 parser set equals the computed closure, the "or L2 text" option is gone, and K3 checks three methods plus one run on each board - fix:none - why:`closure.js` output; proposal C.1 lines 228-232, K3 line 413
- S20 - status:FIXED - action:YES - SlashSchedule holds no `rev` - fix:none - why:proposal C.2 line 257
- S21 - status:FIXED - action:YES - DailyDay "What happened" reads "Needs you held 12 items. 10 were decided, and 2 carry to Sat 5 Dec." - fix:none - why:proposal C.6 line 330
- S22 - status:FIXED - action:YES - C.4 gives the status values: 16 and 13 new at 08:05, 17 at 09:12, the filter options, and "and 3 more" / "and 4 more". The status revision of 04:36 uses them - fix:none - why:proposal C.4 lines 314-318; status-components-proposal lines 145-146, 226
- S26 - status:FIXED - action:YES - E.4 uses the shared HANDOFF:198 sentence, word for word the same as status G.4 - fix:none - why:proposal line 557; status-components-proposal G.4 line 399

### New findings

- B13 - status:OPEN - action:YES - Held Status card in the wrong place - The agreed rule says that a held Status posts its group after the daily status: status proposal D2 (line 419), C (line 96) and its page text G.1 (line 315). Schedule B.1 says "right after the Today card", and C.2 feeds the card "right after the Today card, before the summary card". S14 checks "the turn right after the Today card". On SlashSchedule, the Today card plus the summary card are the board form of the daily status (the summary card is "the window card of `/status from=last`", `workbench-service.md:199`). So revision 3 puts the Status group inside the daily status, not after it - fix:B.1: "A held Status posts its group after the daily status at the open." C.2 `openDaily`: feed the `statusCard` turn after the summary card. S14: "The turn right after the summary card is a status card of Acme Mobile ..." - why:status-components-proposal lines 96, 315, 419; proposal B.1 line 151, C.2 line 268, S14 line 388; `workbench-service.md:199`

- S27 - status:OPEN - action:YES - M1 asks for a pill that Main does not have yet - M1 passes only when "the pill 'Needs you · 17' links to `#needs-you`". Main has no header pill and no `id="needs-you"` today. The status proposal adds both (E.1 line 158), but C.4 also runs before the status rework ("If the status rework ... lands first"). If the schedule build lands first, M1 cannot pass - fix:In M1, make the pill clause apply only after the status rework: "After the status rework, the pill ... links to `#needs-you`." Status check M5 already covers the pill - why:`grep -n "needs-you\|pill" Main.dc.html` finds only `needs-<id>` rows and a style helper; status-components-proposal line 158, M5 line 243; proposal C.4 line 300, M1 line 401

- S28 - status:OPEN - action:YES - Old status bullet is now out of date - The C.4 bullet still says "The status text of Dec 5 21:04 still says ... The status revision replaces these values." The status proposal of 04:36 already replaced them, so the bullet sends a builder to look for a conflict that no longer exists - fix:Delete that bullet - why:proposal C.4 line 319; status-components-proposal lines 23, 96, 145-146

- S29 - status:OPEN - action:NO - SchedulePage `dayOf` differs in source - C.1 says to copy the set "without a change" and to keep a member only "when that member is equal". SchedulePage `dayOf` is not equal in source (it uses `dows`/`mons`), so the copy replaces it. That is safe, because `dayNames` and `monthNames` are in the constant list and the output is the same - fix:No change - why:`clash.js` output; `SchedulePage.dc.html:287`

### Revision 3 verdict

NOT READY. Two items stop READY:

- B8: two harness lines still break after C.2 (`h_rev.js:5` and `h_cron.js:84`).
- B13: the held Status card posts before the summary card, against the agreed rule "after the daily status".

Both fixes change one or two lines each. With B8, B13, S27 and S28 applied, I expect READY.

S26 is fixed: the shared HANDOFF:198 sentence matches the status G.4 text word for word. C.4, M1 and M2 point to the live Needs you component (`needs-<id>`, 17 at 09:12). Only the pill clause of M1 waits on the status rework (S27).
