# Review: the status build on the boards

Reviewed: `Main.dc.html`, `SlashStatus.dc.html`, `DailyDay.dc.html`, `Components.dc.html` (with `DailyComponents.dc.html` through `scope`) and `canvas.json` rules 9 and 17. The base is `review/status-components-proposal.md` after revision 3 and its B9, S32 to S34 fixes. The cross-check is `review/schedule-edit-due-proposal.md` revision 2.

## Check runs (2026-12-06, from `scripts/ui-preview`)

- `node h_status.js`: "passes 36 fails 0".
- `cd kd-ui/project && node ../../builderb/harness.js *.dc.html`: 21 boards "ok", `{"missing":0,"clicks":631,"renders":1399}`.
- `h_cron`, `h_da`, `h_gram`, `h_main`, `h_page`, `h_rev`, `h_scope`, `h_tabs`: each "fails 0", with missing 0 where the harness reports it.
- Lens checks: D1 to D3 exit as specified. D4: `boards` keys equal `order`, each file exists, no title holds "lens", and `s1` holds rules 16 and 11 of the lens build.
- Own probes:
  - No duplicate id on Main or in any of the 11 SlashStatus scenarios. `needs-you` exists once where an all-projects group exists, and never in the narrower scenarios (`project`, `feature`, `nodes`, `partial`).
  - On Main, Done on the 09:00 card gives "Done · 09:13" there and "Done · 09:13 · in Daily" on `sr1`. The count then reads "Needs you · 16" in the pill and in the heading, without "now".
  - A page load with `#needs-sr1` lifts the cap and opens that row.

## Fidelity and counts

- Main: the order is Today's schedule, the headline, Needs you, Why work waits, Changes, Running now, Projects. The headline reads "16 items need you, 13 of them new". The live heading reads "Needs you · 17 now", and the filter totals 17 (Acme Platform 9, Acme Mobile 5, KanthorD 2, Bakery client 1). The rows split as Holds work · 9 and Holds nothing · 8, with "and 4 more". At 09:14, the Yumi answer holds Running now · 3 and Node states with "Components read from KanthorD at 09:14".
- SlashStatus at 16:10: 13 items (Acme Platform 9, Acme Mobile 3, KanthorD 1). The rows split as Holds work · 9 and Holds nothing · 4, with Merge × 3. The feature scope has 7 items, and the partial scenario drops the run count from the headline.
- DailyDay: the Fri daily status at 07:05 and the fired status at 08:30 start collapsed, with distinct button names. The fired status shows "Needs you · 0 / Nothing needs you." and no Status now.
- The other pills: SlashPlan, SlashSchedule and DailyAgents show 13 at 16:10, and MissionChat shows 7 in the feature. DailyHandoff does not match (S1).
- Rules 9 and 17 in `canvas.json` equal the proposal text. Rule 2 is unchanged.
- The untrusted text rule holds. The boards bind every name, reason and quote as plain text. The Yumi components carry the KanthorD footer. No board shows a model-written number in a component.

## Builder decisions

- Hidden rows as zero-height anchors, with a hash that lifts the cap: accept. A page load with `#needs-<id>` opens the row. The empty span gives an in-page hash a landing point next to "and 4 more", and it holds no text for a screen reader.
- One decision for the 09:00 card and `sr1`: accept. It follows schedule rule 15, and the receipt shows its place.
- Status now on Main shows a preview note: accept. Main is a fixed thread, and SlashStatus previews the new group.
- No "off during an active run" state: accept for the preview. The rule stays on `workbench-service.md` and in the `apps` HANDOFF item (S6 records it).
- The planned badge on Today's schedule on SlashStatus: accept. On Main the whole card already carries "(planned)".
- The feature name in the queue line of a feature scope: accept the text. The proposal still writes "<Project> · …" (S6).
- The group markup copied 5 times on 3 boards: accept (S9).

## Findings

- S1 - status:OPEN - action:YES - DailyHandoff pill count - DailyHandoff runs at 10:02 on Sat 5 Dec. Its pill and panel read "Needs you · 14", the count before the schedule ruling. Main reads 17 at 09:12 with the 3 open schedule items, and no decision follows before 10:02. - fix:Set the DailyHandoff pill and the `needshead` text to "Needs you · 17". Or derive the count as Main does, engine items plus open schedule items, with no decision before 10:02. - why:`DailyHandoff.dc.html:84`, clock 602 at `:224`; `Main.dc.html` `openCount` 17; `review/schedule-edit-due-proposal.md:197-201`.
- S2 - status:OPEN - action:YES - A Today's schedule line ignores a decision - After Done on the `sr6` row, the row shows "Done · 09:13", but the Today's schedule line still ends "· in Needs you". Schedule revision 2 says that the line then shows the receipt with its place. - fix:In the Today's schedule component, a decided open item ends "· Done · 09:13 · in Needs you", from the shared `done` state. Do the same on SlashStatus when a scenario decides a listed item. - why:`review/schedule-edit-due-proposal.md:157`; probe on `Main.dc.html` (row `sr6`).
- S3 - status:OPEN - action:YES - Rows are no lists, and the bullet glyph is read aloud - Proposal D asks for `ul` and `li` rows. No status component uses them. Each line of Why work waits starts with a visible "·" span that a screen reader reads as "middle dot". - fix:Render the rows of Today's schedule, Why work waits, Changes, Running now and Projects as `ul` and `li`. Delete the "·" span, or give it `aria-hidden="true"`. Apply the change to all 5 group copies. - why:proposal D Accessibility; `Main.dc.html:164` (`isWaits` line template); no `<ul` in `Main.dc.html`, `SlashStatus.dc.html` or `DailyDay.dc.html`.
- S4 - status:OPEN - action:YES - Past-day receipts have no time - The Fri Needs you rows read "Merged on GitHub · 3 nodes completed", "1 approved, 1 rejected" and "Done". The receipt rule is "<Result> · <time>". - fix:Give each past row its time, for example "Done · 08:12" and "Attempt 2 opened with the change · 07:52". The heading line "All decided by 08:20." stays. - why:`canvas.json` rule 14; `workbench-service.md:91`; DailyDay render, expanded 07:05 group.
- S5 - status:OPEN - action:YES - The sender word changes with the scope - A typed `/status` shows "· status · Acme Mobile", "· feature · Acme Platform › Passkey sign-in" or "· node · Acme Platform › Passkey sign-in". One meaning gets three words. - fix:Use "· status · <scope>" for each typed `/status` group. The scope text already names the level. Keep "daily status" and "scheduled status". - why:`CLAUDE.md` Communication rule 2 (one word per meaning); proposal C sender rules; SlashStatus render of scenarios `feature` and `nodes`.
- S6 - status:OPEN - action:YES - Builder decisions are not recorded - The feature queue line, the hash cap lift with hidden anchors, the Status now preview note and the missing run state live only in the boards. - fix:In the proposal, change A row 3 to "<Project or Feature> · <n> nodes wait in the queue". Add one E note for the hash lift and the anchors. Add one F note that the run state is not previewed. Name the page that records each item before the report closes. - why:`CLAUDE.local.md` "Sync brainstorm"; proposal A row 3.
- S7 - status:OPEN - action:YES - The Components "Used in" values are wrong for some items - Each new status item reads "Used in: Daily, Daily day, Slash status, Feature chat". Today's schedule and Projects never show in a feature chat. Node shows only on Slash status. The Today's schedule "Reads" value is an operation name, but the other rows use words. - fix:Today's schedule: "Daily, Slash status". Projects: "Daily, Daily day, Slash status". Node: "Slash status". Reads of Today's schedule: "the schedule items of the human". - why:proposal B matrix; `Components.dc.html` `home` values; Components render, scope `daily`.
- S8 - status:OPEN - action:NO - Headings start at h3 - Main and SlashStatus hold no `h1` or `h2`, so the component `h3` headings skip two levels. - fix:No change in this build. The page header belongs to the board shell, not to the status design. - why:WCAG 1.3.1 does not require sequential levels. The `h3` headings still give heading navigation in a fixed order.
- S9 - status:OPEN - action:NO - The group markup is copied 5 times - Main (2), DailyDay (2) and SlashStatus (1) each hold a full copy of the component template. The two Main copies differ only in the data root. - fix:No change. If a template change lands, apply it to all 5 copies, and rerun `h_status.js` and the click harness. - why:`dc-import` passes only static props, and each group shares live row state with its host board. `diff` of `Main.dc.html:72-346` and `:371-645` shows 3 lines of difference.

## Result

READY, with S1 to S7 as follow-ups. No finding blocks the build. Every check and harness passes, the counts match across the status boards, and the visible text, ids and untrusted text rules hold. Fix S1 and S2 before the next publish, because they show a wrong count and a stale line.
