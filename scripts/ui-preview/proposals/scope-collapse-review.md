# Review: scope line and collapsible components

Reviewed: SlashStatus, Main, DailyDay, Components, `canvas.json` rule 17, `h_status.js` and `h_edit_due.js` M3. The base is the owner request of Ulrich and the Aelita decisions in the brief.

## Check runs (from `scripts/ui-preview`)

- `node h_status.js`: "passes 73 fails 0".
- `node h_edit_due.js`: "edit-due fails 0 passes 29 missing 0", with the template walk at missing 0.
- `node lens/checks.js`: "all 20 checks pass".
- `cd kd-ui/project && node ../../builderb/harness.js *.dc.html`: `{"missing":0,"clicks":701,"renders":1543}`.
- `h_cron`, `h_da`, `h_gram`, `h_main`, `h_page`, `h_rev`, `h_scope`, `h_tabs`: each "fails 0".

## Probes

- Ids: no id repeats on Main, on DailyDay (collapsed or expanded) or in any SlashStatus scenario in Daily, project chat or feature chat. Each scope link targets an id that exists: `dailycomps-<component>` on Main and DailyDay, and the matching ids on SlashStatus. The only links that point to nothing are the old `href="#"` links, outside this change.
- Disclosure: each `h3` holds a native `button` with `aria-expanded` and `aria-controls`. The controlled `div` stays in the DOM when it collapses, so `aria-controls` never dangles. The chevron is `aria-hidden`. The heading keeps its count when collapsed ("Needs you · 17 now").
- Expand from a link: collapse Needs you on Main, then press the pill. The rows come back. A scope link to a collapsed component also expands it.
- In a collapsed past group on DailyDay, the scope names are plain text, not links, so no link points into hidden content.
- Deep link: a page load of Main with `#needs-sr1` opens the `sr1` row. The lens back links load the page, and every component starts expanded, so a `#needs-<id>` link always resolves. No blocker.
- Scope lines:
  - All projects: "Not in this scope: Node states, Node".
  - Project and feature: "Not in this scope: Today’s schedule, Projects, Node".
  - Neither line names Changes since or Cost.
  - The Yumi answer on Main has no scope line.
- Earlier build follow-ups:
  - S3, S5 and S7 are now fixed: the rows are `ul` and `li` with no bullet glyph, every typed `/status` sender reads "· status ·", and the Components "Used in" values are correct.
  - The carried counts are also fixed: Main shows "2 items carried to today", and the DailyHandoff pill reads 17.

## Findings

- S1 - status:OPEN - action:YES - The node scope says that Needs you is absent - A node group reads "Not in this scope: Today’s schedule, Needs you, Why work waits, Running now, Projects, Node states". For "Add recovery codes", the headline says "It needs you", and the Node component holds the Needs you row and its acts. The matrix shows these three components "in Node", not as absent. - fix:For a node scope, write "Not in this scope: Today’s schedule, Projects, Node states". Add no line for the three components that Node shows. Change the scope-line rule in the proposal and in rule 17 to match. - why:proposal matrix `:68-71` ("no: the row shows in Node"); SlashStatus scenario `nodes` render.
- S2 - status:OPEN - action:YES - The Fri Today's schedule misses the 08:45 reminder - DailyDay posts the fired reminder "Check the LA7 run in Worker V3 build" at 08:45. Its day summary carries the reminder to Sat. Main lists it as "Fri 4 Dec 08:45 · … · in Needs you". The new Fri Today's schedule lists only 4 items and omits it. - fix:Add "08:45 · Reminder · “Check the LA7 run in Worker V3 build” · in Needs you" under "Later today", between the 08:30 and 09:00 lines. - why:`DailyDay.dc.html:36`, `:674-675`; Main Today's schedule line "Still open from earlier days".
- S3 - status:OPEN - action:YES - The scope line reads its separators aloud - Each "·" between the scope links is a plain `<span>·</span>`, so a screen reader reads "dot" between the names. - fix:Give each separator span `aria-hidden="true"`, on Main, SlashStatus and DailyDay. - why:`Main.dc.html:72` (the same template is on the other two boards); proposal D Accessibility.
- S4 - status:OPEN - action:YES - One decision shows a receipt in one place only - The Fri Today's schedule line reads "09:00 · Resume Crash list screen · Not run · Done · 09:05". The thread card of the same act still reads "Not run · 09:00 · Crash list screen is Executing, not Paused." with no receipt. - fix:Add "Done · 09:05" to the 09:00 scheduled act card on DailyDay. - why:rule 15 (one decision closes each place); `DailyDay.dc.html` 09:00 "scheduled act" card.
- S5 - status:OPEN - action:NO - An in-page hash to a collapsed row finds no id - When the human collapses Needs you, the rows unmount with their `needs-<id>` ids. An in-page change to `#needs-<id>` then lands nowhere. - fix:No change. - why:No in-page link targets a row. The lens back links load the page, and every component starts expanded. The probe with `#needs-sr1` opens the row.

## Result

READY. No finding blocks the change. All checks and harnesses pass, no id repeats, and a deep link to a row still opens it. Fix S1 and S2 before the next publish, because they show a wrong absence and a missing item.
