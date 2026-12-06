# Cross-screen pass · work list (2026-12-05)

Source: `cross-screen-todo.md` and the "Cross-screen" sections of `slash-since-review.md`, `slash-plan-review.md`, `slash-status-merged-review.md`, `slash-schedule-board-review.md`, `schedule-page-review.md`, `slash-review.md` (B1, B2, B3, B11, S1, S2, S3).
All paths below are in `scripts/ui-preview/kd-ui/project/` unless stated.

## World anchors (every board agrees)
- Now on the command boards: Sat 5 Dec 16:10. Main shows the same Saturday at 09:14.
- The node states, attempts and counts of `SlashStatus.dc.html` are the source of truth (63 nodes, 32 completed). Examples: Session revoke on passkey removal Available since 14:20; Symbolicate crash reports Available since 15:05 (attempt 1); Crash grouping Completed; Passkey sign-in API External.Requested.
- At 16:10 Needs you holds 13 items: Acme Platform 9, Acme Mobile 3, KanthorD 1, Bakery client 0. 7 of them are in Passkey sign-in. At 09:14 on Main, the count can differ only by events between 09:14 and 16:10 that SlashStatus shows (for example the 14:20 unblock and the 15:05 resume). State the Main count that follows.
- The 07:00 summary on Main: "20 nodes ended and 11 completed" (the stat tiles too).
- One Daily agent today. Multi-agent Daily is a separate redesign in progress: do NOT change the "Context N%" line, the context popover, or anything about agents in this pass.

## Rulings for this pass (Aelita)
- R1 Terms: Project, Feature, Feature chat, Node. Never "mission" or "claim" in visible text. File names in `href` stay.
- R2 Apply path: the Apply card builds the import from the project export plus the feature draft. It shows counts, each retirement by name, the reason and the problems. Apply is off when a change names a node outside the feature. No "Retire 0" claim. No operation names.
- R3 Receipts: "<Result> · <time>". No operation names anywhere (for example "28 nodes added to Acme Platform · Wed 11:05", "Revision 3 saved · 09:22", "Retired · 10:22").
- R4 A plain-text act in a chat posts an approval card (act in words, node, feature, state, reason, consequence) before the receipt.
- R5 Roles, guests and membership show "(planned)". Every authenticated human has the same authority.
- R6 Needs you surface: on every Daily board the pill toggles the inline Needs you panel under the header (the SlashSchedule pattern). Main keeps its Needs you section in the chat.
- R7 Pre-built pages (DailyReport, SchedulePage) use one layout: Rail on the left, breadcrumb "Daily › <page>", "Back to Daily".
- R8 Menus on every Daily board: `/status [target] [from=<when>]`, `/plan <project> <request>` (Daily only, planned), `/schedule <when> <what>` (planned). No `/since`, `/remind`, `/compact`, `/clear` anywhere.
- R9 Fresh-context text: "Your schedule and Needs you stay." (text change only).
- R10 Display names come from the Rail block; the engine project name is a slug; completion rows show "· project · <slug>".

## Builder A · Daily core: Main.dc.html, DailyDay.dc.html, Diary.dc.html, DailyReport.dc.html
- Main: 07:00 summary 20/11 and tiles; running lines without phase or bar; labels "Edit in Passkey sign-in" / "Open in Passkey sign-in"; Bakery client in the Project filter; delete the `/compact`, `/clear` chips and all slash chips; Needs you rows reconciled to the world anchors (Symbolicate crash reports is not "Paused · turn budget"; Session revoke row per the anchors); the 09:00 reminder becomes the schedule item "Reply to the Bakery client about the footer copy", meta "Set … in Bakery client › Site refresh", [Open the chat] [Done] [Snooze to 14:00], planned badge; a planned Today card at 08:05 with "Open the Schedule page" (SchedulePage.dc.html) that lists the missed act of SchedulePage (Resume Crash detail screen, due 07:30); a request decided on the Schedule page reads "Scheduled · <time> · on the Schedule page"; Needs you rule line "To come back to a thread, use Snooze on its row."
- DailyDay: R3 and R4 on the Android act (approval card, then "Retired · 10:22" or the discard that the engine allows; check `slash-review.md` B3 and `slash-since-review.md`); "Done at 10:20." becomes "Done · 10:20" with a planned badge; the 22:00 compaction marker moves after an exchange or goes; the Fri 07:00 queue "Merge × 3 · infra, web-app" with "3 nodes completed", plus "Blocked · Rate limit on reset request · Attempt 2 opened with the change".
- Diary: day metas Mon 0, Tue 0, Wed 2, Thu 9, Fri 9 nodes completed; Thu drops "Rate limit on reset request completed"; the Week 48 line cannot claim 38 completed (all projects hold 32); today line stays "Overnight: 20 node ends across 3 blocks."
- DailyReport: R7 layout; remove Reset token audit and Add recovery codes from "Node ends since 18:00"; Add recovery codes at attempt 1; one rebuild time that fits the world (no node end at 08:41).

## Builder B · Chats: MissionChat.dc.html, Plan.dc.html, PlanFresh.dc.html, PlanResume.dc.html, DailyLens.dc.html, Team.dc.html, Invite.dc.html, Components.dc.html and its wrappers
- R1, R2, R3, R4, R5 on every board in this group.
- MissionChat: feature pill and nav count "Needs you · 7 in Passkey sign-in"; the side list holds those 7; the Link update card stays in the chat, outside Needs you.
- PlanFresh: "Daily attached nothing."; the binding line becomes "data-jobs is not a binding of Acme Platform yet. Add it on the project page."; delete the import-preview operation lines.
- PlanResume: delete the import-preview operation lines; Apply per R2.
- DailyLens: the lens summary comes from chat state ("<n> messages in Plan · <name>", draft state, open resource requests); chat text is not quoted into Daily; the fallback text "Daily answers from KanthorD state. To send work to a chat, start with @."; roles planned.
- Team, Invite: roles, guests and membership "(planned)"; Team line "A binding of the project lists the instance."

## Builder C · Command boards: SlashStatus.dc.html, SlashPlan.dc.html, SlashSchedule.dc.html, SchedulePage.dc.html
- R8 menus on all four (SlashStatus still has `/remind`; SlashPlan still has `/since` and `/remind`).
- R6 Needs you surface on SlashStatus and SlashPlan (copy the SlashSchedule inline panel; drop the "side panel" note).
- R9 text in SlashStatus.
- SlashStatus `pauseConfirmText`: "starts no new work" (no "claim").
- R7 on SchedulePage only if its layout differs from DailyReport after Builder A (Builder A owns DailyReport; keep SchedulePage as the reference layout).
- Check each board against the world anchors; fix any count or state that disagrees.

## Aelita (coordinator)
- `canvas.json` sticky rules: rule 3 adds the Schedule page; rule 6 one mission per project wording (R1); rule 8 roles planned; rule 9 per spec S2 with "fresh context" and no compact/clear; rule 11 adds the `/plan` sentence; rule 12 and 15 use Feature/Feature chat; rule 14 adds the Snooze rule; t2 title without "Mission". Leave anything about agents for the multi-agent redesign.
- Spec and brainstorm items go to the HANDOFF pull request stage.
