# Review: schedule edit and due build on the boards

Date: 2026-12-06. Reviewer: Aelita (review sub-agent). Read only, except this file.

Subject: the build of `review/schedule-edit-due-proposal.md` (revision 3 and its final fixes). Built boards: SlashSchedule, SchedulePage, Main, DailyAgents, Components, DailyDay, Diary, and `canvas.json` rules 4, 14 and 15.

## Checks I ran

All commands run from `scripts/ui-preview`.

| Command | Result |
|---|---|
| `node h_edit_due.js` | `edit-due fails 0 passes 27 missing 0` (S1-S15, P0-P4, M1-M3, A1, K1-K3) |
| `node h_status.js` | `passes 36 fails 0` |
| `node lens/checks.js` | `all 20 checks pass` |
| `node h_cron.js`, `h_tabs.js`, `h_da.js`, `h_main.js`, `h_rev.js`, `h_scope.js` | 0 fails and 0 missing each |
| `node h_ui.js` | runs to the end; it prints only, with no assert |
| `cd kd-ui/project && node ../../builderb/harness.js *.dc.html` | `{"missing":0,"clicks":637,"renders":1412}` |
| `node harness.js kd-ui/project/SchedulePage.dc.html` | `rows checked 504 missing 2100` (B1) |

Manual checks:

- I rendered the visible text of each built board with the `render` of `h_edit_due.js` (`rv_build.js`, outputs in `scratchpad/rv_*.txt`).
- I scanned that text for operation names, "mission", "claim" and "lens". Nothing found.

Facts that hold on the boards:

- **Edit in all places:**
  - SlashSchedule has the set card (S1), the agent card (S6), the list row (S7) and the fired card (S9).
  - SchedulePage has the row (P1).
  - DailyAgents has the agent card (A1).
  - Main has the 09:00 card. Edit opens the form, checked by hand.
  - Each form is `<form aria-label data-form="schedule-edit">` with labelled inputs, per-field `aria-invalid` and `aria-describedby`, a polite preview, an error id, and Save / Stop editing. Each Edit button carries `aria-expanded`.
- **Counts:**
  - SlashSchedule reads 13 at 16:10, and SchedulePage "Busy week" shows no Open group.
  - Main at 09:12 shows the headline "16 items need you, 13 of them new" and the live "Needs you · 17 now".
  - The filters read "All · 17", "Acme Platform · 9", "Acme Mobile · 5", "KanthorD · 2" and "Bakery client · 1", and the list ends "and 4 more". The pill "Needs you · 17" links to `#needs-you`.
  - DailyDay reads "Needs you held 12 items. 10 were decided, and 2 carry to Sat 5 Dec.", and Diary reads "2 carried to Sat".
- **Harness rewrites:** each rewrite asserts the same behavior through the new surface.
  - `h_rev.js:5` reads "1 is paused and 1 is blocked" on the status card.
  - `h_cron.js:89` counts the two scheduled status cards.
  - `h_cron.js:56-71` keeps the cron and shortcut round trip through the form.
  - `h_tabs.js:28-29,40,46,94,97` hold the new counts, chips and form values.
  - `h_da.js:13` is check A1.
  - `h_scope.js:22` uses `isChatLink` for the same link.

## Findings

- B1 - status:OPEN - action:YES - One regression gate of the proposal still fails - Section D lists `node harness.js kd-ui/project/SchedulePage.dc.html` with the pass condition "0 fails and 0 missing". It now reports `missing 2100`. The cause is the harness, not the board: its button field list (`btnF`, line 10) still requires `isLink`, `href` and `title`. The new page buttons have the shape `isButton, isPlain, isToggle, id, expanded, label, aria, fn, style`, because the Edit link is gone. The template walk of `h_tabs.js` and `h_edit_due.js` finds 0 missing, so the board renders correctly - fix:In `harness.js` line 10, set `btnF` to `['isButton','isPlain','isToggle','id','expanded','label','aria','fn','style']`. Then run it again and expect `missing 0` - why:`harness.js:10`; `SchedulePage.dc.html:674-675` (the `btn` and `editBtn` shapes), `:82-84` (the template reads `isPlain`, `isToggle`, `id`, `expanded`)

- S1 - status:OPEN - action:YES - Daily act counts differ between Main and SlashSchedule - Main counts the missed act sm1 in "Acme Mobile · 5", but SchedulePage shows its source chat as "Daily". SlashSchedule's "late" panel counts the same kind of item under "Daily · 2 · Reminder 1, Not run 1", not under Acme Mobile. Canvas rule 15 says "A Daily schedule item has no project and shows under the filter All". That rule matches SlashSchedule but not Main. An act targets a node, so it has a project - fix:Change rule 15 and proposal B.2 to "A Daily Reminder has no project and shows under the filter All. An act shows under the project of its target." Make the SlashSchedule `needRows` count an act in the line of its target project (Acme Mobile). The "Daily" line then counts Reminders only. Main stays as built - why:`rv_ss_late.txt` panel lines; `rv_Main.txt` filters; `SchedulePage.dc.html` m1 (no `source`, so it is Daily); `canvas.json` `notes.s1` rule 15

- S2 - status:OPEN - action:YES - Edit preview of an open item shows a past time - On the fired card of an open one-off (SlashSchedule after Jump, at 09:01) and on the Main 09:00 card (at 09:12), the form opens with the preview "Runs Mon 7 Dec 09:00." or "Runs Sat 5 Dec 09:00.". Both times are past. `openEdit` builds the preview from `item.at` without a check of the state - fix:In `previewLines`, for an `open` one-off with an unchanged When, show "Due <day> <time>. It waits in Needs you." Change the same branch in each board copy (SlashSchedule, Main, DailyAgents, SchedulePage). Add to S9: "After Edit on the fired card, `form.preview[0].text === 'Due Mon 7 Dec 09:00. It waits in Needs you.'`" - why:`SlashSchedule.dc.html:961-972,1063-1064`; `Main.dc.html:935`; render of Main after a press of Edit

- S3 - status:OPEN - action:YES - Panel note is false on SlashSchedule - The Needs you panel of SlashSchedule now holds schedule rows with Done, Snooze, Run now and Cancel. Under them, it still says "The items and their actions are in Needs you on the Main board." - fix:On SlashSchedule, change the note to "The engine items and their actions are in Needs you on the Main board." - why:`rv_ss_late.txt` line 20; `SlashSchedule.dc.html` panel template

- S4 - status:OPEN - action:YES - Lens D5 exempts any form that holds the marker - The check skips each form with `data-form="schedule-edit"`. A composer form with the marker would pass. Rule 16 allows one composer per page - fix:In `lens/checks.js` D5, accept a marked form only when its inputs carry the ids `edit-what-`, `edit-target-` or `edit-when-` and it holds no `textarea`. Count every other form as before - why:`lens/checks.js:59`

- S5 - status:OPEN - action:NO - SlashSchedule receipts have no `role="status"` - A.8 says "The receipt keeps `role="status"`". The SlashSchedule receipt spans never held it (`bk/SlashSchedule.dc.html`). After Save or a decision, focus moves to the receipt (`tabindex="-1"`, `receipt-<place>`), so a screen reader reads it. SchedulePage receipts hold the role - fix:No change - why:`SlashSchedule.dc.html` receipt spans; `SchedulePage.dc.html` receipt span; A.5 focus rule

- S6 - status:OPEN - action:NO - Project chat pill includes feature items - The builder counts the open items of the project and of its features in a project chat pill. B.2 names only "the pill of its chat". The engine pill of a project already includes its features (`needRows`: "Acme Platform · 9 · ... Passkey sign-in 7"), so the roll-up follows the existing rule - fix:No change. Record the roll-up in B.2 with the next page sync - why:`SlashSchedule.dc.html:654-658`; builder note

- S7 - status:OPEN - action:NO - M1 and M2 press Show all first - sr1 and sm1 sit after row 10 of the live component ("and 4 more"), so the rows render only after Show all. The checks keep their pass conditions, so they are not weaker - fix:No change - why:`h_edit_due.js:300,315,321`

## Verdict

NOT READY.

- One blocker is open: B1. A regression gate that the proposal names reports `missing 2100`, because the harness still requires the old button fields.
- The fix is one line in `harness.js`, and it changes no board.

After B1 and S1-S4 are fixed, the build is READY.

The build matches the proposal on the edit form in all places, the due card and its acts, the counts at 16:10, 08:05 and 09:12, the filters, the status cross-board rules and the visible text rules. No harness rewrite weakened a check.
