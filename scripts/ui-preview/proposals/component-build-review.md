# Review: component library build (L0 to L4b, list roles, tone pass)

Date: 2026-12-06. Reviewer: Aelita (Opus sub-agent, read-only on boards and harnesses). Scratch scripts: `review/tmp-lib/` (parity2.js, cmp.js, dupid.js, before/).

## Verdict

The build is a sound refactor. Rendered text, ids, aria and data-* attributes are equal before and after on all six views, except the intended list roles and the SlashStatus receipt ids. All gates pass. One open blocker: three hosts still pass muted preview lines into ScheduleEditForm, so the shared form looks different per view.

## Method for check 1 (parity)

- Before tree: `review/tmp-lib/before/` = project copy with the six boards from the backups (Main and SlashSchedule and DailyAgents from bk-lib2, DailyDay and SlashStatus from bk-lib4, SchedulePage from bk-lib0/kd-ui-project) and no library files. After tree: `kd-ui/project/`.
- Renderer: lens/h_nav `dom()` with the L0 expander. States: breadth-first click sequences up to depth 3 (depth 2 and 3 use only controls that the previous click revealed), plus "bad When + Save" in each state with an edit form. SlashSchedule ran twice (no seed, and seed `/schedule`).
- Compared: text nodes and the attributes id, role, for, href, tabindex, type, value, title, aria-*, data-*. Bare `<div>` wrappers are ignored (component roots). Style is not compared; tone changes are judged by source diff.

## Differences found (all states)

| View | States | Differences | Judgment |
|---|---|---|---|
| Main | 146 | `ul > li#needs-*` became `div[role=list] > div#needs-*[role=listitem]` | Intended (list roles; NeedsRow root is a div because the sc-host div sits between) |
| DailyDay | 13 | none | Parity |
| SlashStatus | 324 | list roles as Main; receipt `div[role=status]` gained `id="receipt-<prefix><id>"` and `tabindex="-1"` (8 rows) | Intended (L4b drift fix). Form and Edit not added: SlashStatus and DailyDay have no row with an `edit` act, so that part of L4b is moot |
| SlashSchedule | 125 + 128 | none | Parity |
| DailyAgents | 149 | none | Parity |
| SchedulePage | 101 | none | Parity |

- Duplicate ids: none in any state, before or after. Empty ids: none.
- Every edit-form input has a `label for`. Each `aria-describedby` token resolves to an id in the same state.
- No THROW in any state. No IMPORT MISSING.
- Tone (source diff bk-lib4b to now): Main, SlashStatus, DailyDay view-model strings changed #5d6963 and #3c4641 to #1d2421 (chevrons, done badge and title, Pending and Discarded chips, Main edit preview). Intended.

## Blockers and suggestions

- B1 - status:OPEN - action:YES - Muted preview lines reach ScheduleEditForm - The form renders `pv.style` from the host. SlashSchedule.dc.html:1492 (lineStyle at :1454 `color:#5d6963`), DailyAgents.dc.html:1354 (`color:#5d6963`) and SchedulePage.dc.html:733 (lineStyle at :700 `color:#5d6963`, no font-size) still pass muted styles. Main.dc.html:605 passes #1d2421. The same component shows two tones and two sizes. - fix:Move the preview line style into ScheduleEditForm (`font-size:13px;color:#1d2421;overflow-wrap:anywhere`). Hosts pass `preview` as text lines only. Change the four hosts in the same step. - why:The owner bans muted text and asks for one look everywhere. A style string owned by each host breaks both.
- S1 - status:OPEN - action:YES - 1b text edits for the four components not applied - StatusBlock.dc.html:44 "To come back to a thread, use Snooze on its row." and :91 "Each node · one cell, in plan order" stay. NeedsRow.dc.html:19 `r.sub` stays a separate 12.5px line; :51 reason format and :52 `r.note` stay; :26 suggestion has no "Suggestion:" prefix and uses #4a3a63. ScheduleEditForm.dc.html:17 fact lines stay separate. StatusGroup.dc.html:34 group note stays. - fix:Add one named step (L4c) that applies section 1b to these four components, with its own harness updates. Keep the ruled facts (rev 2 item 2). - why:The refactor rule kept text equal, which is correct. The owner rule still needs the edits, and each step changes one thing.
- S2 - status:OPEN - action:YES - Re-record at L4b lowered counts without evidence - bk-lib4b/cov-baseline.before.json to cov-baseline.json: h_status holes 19681 to 19275, h_edit_due render holes 1018 to 962, h_edit_due lens nodes 744 to 716, lens nodes 75660 to 75640. The L4 versions of NeedsRow, StatusBlock and StatusGroup (with the removed `mode` sc-if wrappers) have no backup, so the cause cannot be checked. The drop size fits removed sc-if nodes and their `{{ }}` values. The bk-lib2 re-record only raised counts. - fix:Back up each component file before each step. Make `cov.js --record` refuse a lower count unless `--allow-drop <name.key>` is given, and log the reason in the build log. - why:A gate that any re-record can lower does not prove that no coverage was lost.
- S3 - status:OPEN - action:YES - Coverage gate misses four SlashSchedule harnesses - cov.js:10-26 has no h_more, h_last, h_ui or h_scn. They pass today (h_more refs 37639, h_last 15357, h_ui 18653, missing 0). h_scn walks 0 renders (pre-existing, it runs nothing). Harnesses with no pass line (h_cron, h_rev, h_scope, h_gram, h_page) do not track assertion counts. - fix:Add h_more, h_last and h_ui to COMMANDS. Fix or delete h_scn. Print a pass count in each harness and gate it. - why:L2 named these harnesses. Ungated harnesses can lose refs silently.
- S4 - status:OPEN - action:YES - `snapshot` prop duplicates `canToggle` - StatusGroup.dc.html:51 shows the toggle only when `group.canToggle && snapshot`. canToggle is true only in DailyDay.dc.html:146, which also passes `snapshot`. Main.dc.html:709, :716 and SlashStatus.dc.html:1025 carry `canToggle:false` and dummy `toggle`, `toggleLabel`, `toggleText`. - fix:Keep the `snapshot` prop (rev 2 item 13). Gate the toggle on it only. Delete canToggle and the dummy toggle fields from the Main and SlashStatus view-models. - why:Two sources for one decision, and fields with no reader.
- S5 - status:OPEN - action:YES - `gap` prop varies a shared component per view - StatusGroup.dc.html:16, :52. Hosts pass 10px (Main:71, :78, SlashStatus:102), 8px (DailyDay:44) and 6px (DailyDay:49). It copies the old message-wrapper gap, which each host still sets on its own wrapper. - fix:In the L4c step, use one fixed gap inside StatusGroup and delete the prop. - why:The owner asks for one look everywhere. The prop keeps today's drift as an API. It is correct to keep it in a no-change step.
- S6 - status:OPEN - action:YES - Badge and title tones are computed by each host - Main.dc.html:588 and SlashStatus.dc.html:851 hold copies of `tone()`. Main:616-617 and SlashStatus:925 build badgeStyle and titleStyle. NeedsRow renders whatever style a host sends. - fix:Move tone, done badge and done title style into NeedsRow, driven by `row.badge` and `row.isDone`. - why:Consistency then comes from the component, not from copied host code.
- S7 - status:OPEN - action:YES - Links rely on parent helmet CSS - StatusGroup.dc.html:19, :29 and StatusBlock.dc.html:28, :80, :144 have `<a>` with no inline color. Their color comes from the host helmet `a{color:#1f6f5c}` (Main.dc.html:14). On the component artboards they show the browser default. - fix:Add `color:#1f6f5c` inline to each of these links. - why:The plan rule is all styles inline in components. The artboards then match the views.
- S8 - status:OPEN - action:YES - `noForm` dummy added to SlashStatus - SlashStatus.dc.html:798-801 adds a 30-field empty form for rows where `hasForm` is always false. h_core `lookup` accepts null, and the child falls back to its sample. - fix:Use `form: null` in SlashStatus rows and delete noForm there. - why:No reader needs the dummy fields. The CLAUDE.local rule "no reader, no record" applies.
- S9 - status:OPEN - action:YES - StatusBlock sample is not a block - StatusBlock.dc.html:167 samples `isHeadline` only, so the artboard shows one sentence, not a section with a disclosure heading. StatusGroup.dc.html:42-47 has the same sample. - fix:Make the StatusBlock sample one collapsed `isFail` or `isPast` block with heading, button and body. Keep it small. - why:The artboard is the reference of the component. It must show the component.
- S10 - status:OPEN - action:YES - lens drops the sc-host wrapper - lens/h_nav.js:49 expands the child tree straight into the parent. The runtime puts a block div between them. List ownership (`role=list` > host div > `role=listitem`) and child-combinator checks then pass in lens but are not tested against the real tree. - fix:Emit a `div` node with `data-sc-host` around each expanded child in lens expand(). Re-record lens counts upward. Check the list in the Chrome accessibility tree once. - why:ARIA 1.2 accepts a generic div between list and listitem, but no check proves the runtime tree.
- S11 - status:OPEN - action:YES - Fixture `$preview` key lost - fixtures/nest/NestA.dc.html:17, NestB:17, NestC:17 have `data-props='{"":{...}}'`. The shell expanded `$preview` to an empty string. - fix:Write the key as `"$preview"`. - why:The fixture then matches the board format. It costs one edit.
- S12 - status:OPEN - action:NO - Hard-coded `id="needs-you"` in StatusBlock - StatusBlock.dc.html:36. Two live Needs blocks on one page give a duplicate id. Today only Main dailyStatus is live, and no state shows a duplicate. - fix:None now. If a second live block appears, pass the id in `comp`. - why:No speculative props.
- S13 - status:OPEN - action:NO - Explicit `show-scope="{{ true }}"` - Main:71, DailyDay:44, :49, SlashStatus:102 pass the default value. - fix:None. - why:It is harmless and makes the Yumi case (`{{ false }}`) easy to read.

## Answers per check

1. Parity: see the table. No regression. Only intended changes.
2. Controlled pattern: no open, edit or draft state lives in a component. ScheduleEditForm holds `text`, `when`, `error` only for its own sample (used when `form` is absent). NeedsRow, StatusBlock, StatusGroup have no state. All callbacks come from the host view-model (focus, acts[].fn, skip, confirm*, proposals[].approve/reject, toggle, onProject, onShowAll, views[].pick, nClose, k.go, statusNow, form.on*).
3. Props: `form`, `row`, `comp`, `group` use `editor:null` and `this.props.x ?? sample`. No prop is named `name`. `show-scope` is used (Main yumiStatus false). `snapshot` is used (DailyDay), but see S4. `gap` is used, but see S5. No `mode`, `kind` or `layout` prop remains. ScheduleEditForm defaults `hasFire`, `onFire`, `fireLabel` (only SchedulePage sets them); acceptable. Samples are small; StatusBlock and StatusGroup samples are weak (S9).
4. Styles: helmets hold only the font link and `body{margin:0}`. No generic selector. No #5d6963, #3c4641, #b9c4bd or opacity text in the four components. Muted strings still arrive from three hosts (B1). Links depend on host CSS (S7).
5. Harness: the expander converts kebab to camel, passes raw `{{ }}` values (paths, null, numbers, true/false), keeps literals as strings, walks the child with the child `renderVals()` scope, and reports an undefined whole-value prop where `report:true` (lens, h_status, h_edit_due, h_sender renders, builderb). h_core walk and h_run walk both sc-if branches and do not report, which is correct. The nest fixture proves 3 levels, callbacks, kebab, the text detector, the miss report and the allow-list (12/12). Changed checks: h_edit_due S13 is stronger (rendered form, `Edit the ` prefix, one aria-live, aria-invalid on 2 inputs, two sources scanned). M3 is equal or stronger (rendered row `needs-sr1`, `data-nav="chat"`). lens D5 is widened as rev 2 item 8 says. h_status and h_sender changed only by instrumentation and expansion. No check became weaker. The gate has gaps (S2, S3).
6. Canvas: ScheduleEditForm 2400,8560 760x420; NeedsRow 2400,8120 760x360; StatusBlock 2400,7560 760x480; StatusGroup 2400,6760 760x720. Each equals its `$preview`, each is in `order`, and lens D4 reports no overlap. Content height inside each preview is not measured.
7. Accessibility: list roles are explicit on both levels with the host div between (valid in ARIA 1.2; S10 for proof). Every form input has a visible label. Ids stay unique in every rendered state, including Main with two status groups. Main allows one edit form at a time (one `editId`), so two forms never render together. The NeedsRow artboard alone shows a listitem with no list; this affects the artboard only.

## Results

| Command | Result |
|---|---|
| `node cov.js` | cov ok. h_status passes 84; h_edit_due 30; h_sender 25; lens 20; builderb clicks 668, renders 1496; nest 12 |
| `node fixtures/nest_test.js` | fails 0, passes 12; core refs 13 |
| `node lens/checks.js` | all 20 checks pass; doms 344, nodes 75640 |
| h_more, h_last, h_ui (not gated) | exit 0, missing 0 |
| h_scn (not gated) | exit 0, 0 renders (runs nothing) |
| Parity, 6 views, 986 states | 0 regressions; intended: list roles (Main, SlashStatus), receipt id and tabindex (SlashStatus) |
| Duplicate or empty ids | 0 before, 0 after |
