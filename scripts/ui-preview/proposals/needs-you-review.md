# Review: the "Needs you" proposal against the KanthorD engine docs

Paths in citations are relative to the repository root.
`mission.md` is `engine/docs/cli/mission.md`. `ms.md` is `docs/brainstorm/mission-service.md`. `ms.impl.md` is `docs/brainstorm/mission-service.impl.md`. `intake.impl.md` is `docs/brainstorm/intake-service.impl.md`.

## 1. Engine claim check

| Claim (proposal section) | Verdict | Evidence |
|---|---|---|
| B1: 3 consecutive `budget_end` releases pause the node, rule `further_work_limit`, default 3 | Confirmed | ms.impl.md:150, ms.impl.md:743, mission.md:1308. The cited ms.md "Consecutive failure limit" says only that `budget_end` is no failure (ms.md:566). |
| B1: badge "turn budget" | Partly wrong | `budget_end` has the code `turns` or `wall_time` (ms.impl.md:743, `engine/docs/cli/scheduler.md:453`). |
| B1: acts resume, block + unblock with change, discard | Confirmed | Resume requires Paused (mission.md:435). Block requires Paused (mission.md:464). Discard admits Paused (mission.md:513-516). |
| B2: the rework limit counts review rounds in one attempt; `rework_limit` 2 blocks at round 3 | Confirmed | mission.md:844-858, ms.md:605-606, default 2 at ms.impl.md:149. |
| B2: text "3 review rounds failed" | Wrong in some cases | A round can be a `success` with an `action: yes` finding and still cause a rework (ms.md:595-596). That round did not fail. |
| B3: a Blocked node cannot be paused | Confirmed | Pause states exclude `Blocked` and `Paused` (mission.md:432-434). |
| B4: `landing: human` (default) means a human merges; `landing: kanthord` means the Intake Service merges when required checks pass | Confirmed | `engine/docs/cli/project.md:373`, mission.md:908-909. |
| B4: a human landing of a `branch_push` is visible | Unverified, gap | The engine decides it from the gate files of the assessment, and no read shows them (ms.impl.md:311). A normal `push` also records a `branch_push` request (`engine/docs/cli/project.md:382`). |
| B4 / L: KanthorD merge stops after 60 rounds or `final_refusal`; cause only in a log warning | Confirmed, and no read shows the stop | mission.md:905-915. |
| S1: the engine makes no follow-up recommendation | Confirmed | Proposal content is `{ node_revision }` only (mission.md:616). |
| S1: approval brings an external comment into agent work | Confirmed | The new node reads the link updates of its links (mission.md:635). External text rule: `docs/brainstorm/architecture.md:200-207`. |
| A: Evaluating -> Blocked at round `rework_limit`+1 | Confirmed | ms.md:605-606. The limit and the cause reach Tracking only (ms.impl.md:1022-1023, mission.md:1212). |
| A: "failed criterion line" | Unverified | An assessment holds one `rationale` for the whole criterion and no per-line field (mission.md:1212). |
| A2: failed verification still blocks with rule `rework_limit` | Confirmed | ms.md:606. Stage and output come from Tracking spans (mission.md:553). |
| B: rule `plan_defect`, no rework, rule only in Tracking | Confirmed | mission.md:852-855, ms.md:607, ms.impl.md:1023. |
| B: plan causes are `requirement_conflict` and `criterion_unstated` | Incomplete | The `plan` category holds 7 codes (`docs/brainstorm/tracking-service.vocabulary.md:202`). |
| C: Blocked with `undetermined` | Confirmed | ms.md:605. |
| D: fix-node proposals, `mission.proposal.list`, `mission.proposal.decide` with `approved_proposal_ids` | Confirmed | mission.md:564-603. 1 to 10 ids (mission.md:579). Unselected open proposals are rejected (mission.md:583). Unblock, override or discard rejects all (mission.md:599). |
| E: stop `conflict_unresolved` -> Blocked, no failure count | Confirmed | ms.md:565, ms.md:768, ms.impl.md:745. |
| E: files in conflict from `last_stop.detail` | Wrong | `last_stop` is a field of `PausedContext` only (mission.md:1308). A Blocked read holds `BlockedContext` with the outcome (mission.md:1307). The outcome names the conflict report evidence (ms.impl.md:746). |
| E: `start_point: base_branch` restarts from the base branch; old branch and PR stay open | Confirmed | mission.md:475-482, mission.md:1158. |
| E: `start_point: node_branch` continues | Confirmed | mission.md:476 (default). |
| F: open PR with a current change request -> `other` -> External.Failed -> Blocked | Confirmed | ms.impl.md:340, ms.md:806, ms.md:1131. Only a trusted reviewer counts (`engine/docs/cli/intake.md:606-611`). |
| F: show reviewer and quote | Unverified, gap | The change request read is `direct: true` with no CLI command and no HTTP route (`engine/docs/cli/intake.md:590-595`). A human read holds only end state `other`. |
| G: closed PR without merge -> `other` -> Blocked | Confirmed | intake.impl.md:120. |
| G: show "closed by whom" | Unverified, gap | No human read holds the closer. |
| G vs F distinction | Not computable today | Both read as end state `other` with closing event `external-failed` (ms.impl.md:902). |
| H: Paused, rule `failure_limit`, default 3 | Confirmed | ms.md:577, ms.impl.md:148, mission.md:1308. |
| H: resume does not reset the count | Confirmed | mission.md:534-535, ms.md:575. |
| H: "worker and owner" | Owner unverified | `engine/docs/cli/worker.md` defines no instance owner. |
| I: Paused, rule `further_work_limit`; split = block then unblock with change | Confirmed | mission.md:524-525, mission.md:464. |
| J: External.Requested, `pull_request`, `landing: human`; "Check now" = `mission.node.check` | Confirmed | `engine/docs/cli/project.md:373`, mission.md:890. Discard of a PR request is refused (mission.md:517). |
| K: land by fast-forward or keep the `KanthorD-Tested` trailer; reject = discard | Confirmed | mission.md:939-940, mission.md:517. Detection is a gap (see B4). |
| M: trusted link update on a Completed or Discarded node opens a proposal; `mission.followup.list` / `mission.followup.decide` | Confirmed | mission.md:608-636. Approve with change uses `requirement` / `criterion` (mission.md:1160). |
| N: `mission.finding.undecided.list`, `mission.finding.decide` | Confirmed | mission.md:747-754. `decision_reason` is required (mission.md:1162). |
| O: inbox reason `mentioned`, `mission.inbox_item.done`, `snoozed_until` max 30 days | Confirmed with a gap | mission.md:697-701. A mention on a thread that a node links reads `linked`, not `mentioned` (ms.impl.md:482, mission.md:676). |
| "Inbox" collides with the engine inbox | Confirmed | mission.md:662-704. |
| Unmatched pair checked only at write time; no row for Available work with no live worker | Confirmed | `docs/brainstorm/scheduler-service.md:269-279`. |
| Section 3: dependents from the graph | Caveat | `mission.graph.get` is blocked (mission.md:220). `node list` gives `depends_on` of each node (mission.md:1306). |
| Section 5: PR conflict goes back to rework | Confirmed | intake.impl.md:121. |
| Section 5: B7 image rule | Confirmed | `docs/brainstorm/workbench-service.md:24`, `docs/brainstorm/gateway-service.impl.md:344`. Link rule open: `docs/brainstorm/HANDOFF.md:158`. |
| All acts: "one click, no new text" | Caveat | Every human act requires `reason` (mission.md:1154). Finding decide requires `decision_reason` (mission.md:1162). |
| Escalation agent | No engine record | Planned UI feature only. |

## 2. Design review

- **Name.** "Needs you" works at any hour. It states the one rule of the list: a human must act. "Inbox" collides with the engine inbox. "Run summary" collides with `kanthord run`, and the engine has no run end.
- **Rows.** The row format is correct: badge, title, project, Holds, since. Most open states hold only the facts that a decision needs. Four open states show data that no human read gives: E files from `last_stop`, F reviewer and quote, G closer, H owner. The I "repeating step" needs trace analysis and is no read.
- **Holds.** The signal is computable from `node list` (`depends_on`, `state`, `priority`, `retired_at`). It is useful: it names the work that waits, not a count. Define `+N` exactly, because "the rest downstream" mixes direct and transitive dependents.
- **Ordering.** Two sections and "quick acts first" fit a triage pass. The sample breaks its own rule: row 4 is quick and the oldest, but it is in place 4. Row 6 is quick but sits after the non-quick row 5.
- **Filter.** One filter is enough. The label "Block" collides with the state `Blocked` and the command `node block`. A mission belongs to one project (mission.md:1304), so "Project" is the engine term.
- **Recommendations.** The proposal mixes three sources under one word "Recommended": a fixed rule (C, E, G), model output (A agent, D reviewer proposals) and a UI guess (J "merge both"). Each source needs its own label, or no label.
- **Coverage gap.** A discard satisfies no dependency (mission.md:517). After a discard, each dependent stays Pending with no row.

## 3. Final aligned list

- B1 - status:OPEN - action:YES - Turn budget pause - After `mission.further_work_limit` (default 3) consecutive `budget_end` releases of one attempt, the node goes to Paused with rule `further_work_limit`. It is no block. - fix:Show the item as Paused with the acts "Split in mission chat" (block, then unblock with change), "Resume for one more run" and "Discard". Map the badge from `last_stop.code`: `turns` -> "Paused · turn budget", `wall_time` -> "Paused · time budget". - why:ms.impl.md:150 and ms.impl.md:743 define the pause and the two codes; mission.md:1308 exposes the rule; `engine/docs/cli/scheduler.md:453` lists the codes.
- B2 - status:OPEN - action:YES - Rework limit wording - The limit counts review rounds inside one attempt. With `rework_limit` 2, round 3 is final. Not every earlier round failed. - fix:Show "Round 3 of 3 failed in attempt 1". Take the round from `assessment.round` and the limit from the reviewer span in Tracking. - why:mission.md:844-858 and ms.md:605-606 define rounds; ms.md:595-596 show a rework round can be a `success`; ms.impl.md:1022 puts the limit in Tracking only.
- B3 - status:OPEN - action:YES - No pause on a Blocked item - Pause admits neither `Blocked` nor `Paused`. - fix:Remove "Pause node" from every Blocked and Paused item. - why:mission.md:432-434.
- B4 - status:OPEN - action:YES - Merge items only where a read proves them - `landing: human` PRs are computable. A gate-file human landing (K) and a stopped KanthorD merge (L) are not: no read shows the gate files or the stopped rounds. - fix:Show "Merge" rows only for an unresolved `pull_request` request whose action holds `landing: human`. Mark K and L as planned. Add a HANDOFF item under Mission Service for a read field that marks a human-landing request and a stopped merge run. - why:`engine/docs/cli/project.md:373`; ms.impl.md:311 hides gate files; mission.md:913 puts the merge stop only in a log warning.
- B5 - status:OPEN - action:YES - PR not merged has one shape today - "Changes requested" (F) and "PR closed" (G) both read as end state `other`. The reviewer, the quote and the closer come only from a `direct` Intake read with no route. - fix:Merge F and G into one scenario "Blocked · PR not merged" with the PR number, the repository and a GitHub link. Mark the reason line ("Changes requested by <reviewer>: <quote>" or "Closed") as planned. Add a HANDOFF item under Intake Service for a human read of the change requests of a request evidence. - why:ms.impl.md:340, intake.impl.md:120, ms.impl.md:902 (`external-failed`), `engine/docs/cli/intake.md:590-595`.
- B6 - status:OPEN - action:YES - Merge conflict data source - `last_stop` exists only for Paused nodes. "main changed 03:12" has no read. - fix:Read the conflicting files from the conflict report evidence that `blocked_context.outcome.evidence_ids` names. Delete "main changed <time>". Use the base branch name of the binding, not a fixed "main". - why:mission.md:1307-1308; ms.impl.md:746.
- B7 - status:OPEN - action:YES - Facts with no read - The proposal shows "failed criterion line" (A), "owner" (H) and "repeating step" (I). No listed read gives them. - fix:Show the assessment `rationale`, cut to about 140 characters, in place of a criterion line. Show only the worker instance name in H. Delete "repeating step" from I. - why:mission.md:1212 (one rationale, no per-line field); `engine/docs/cli/worker.md` defines no owner; mission.md:1308 `PausedStop` holds only reason, code and detail.
- S1 - status:OPEN - action:YES - No recommendation from model text, no batch approve - A follow-up approval turns an external comment into agent work. Fix-node proposals are reviewer model output and become node requirements. - fix:M: Approve or Reject per proposal, nothing preselected, no batch approve. D: nothing preselected; the button reads "Approve selected (n)"; state "Unselected proposals are rejected." Show a recommendation only from the Escalation agent (planned), labeled "Suggested by the Escalation agent". - why:mission.md:635 and mission.md:583; `docs/brainstorm/architecture.md:204-205` rules model output and comments as external text.
- S2 - status:OPEN - action:YES - Receipts without operation names - Operation names are debug data. - fix:Show "Discarded · 09:12". Keep the operation in the act history of the mission page. - why:The receipt needs only the result and the time; the act trace already holds the operation (ms.impl.md:1006-1010).
- S3 - status:OPEN - action:YES - One label for each recommendation source - Fixed rules, model output and UI guesses all read "Recommended". - fix:Make the rule default the primary button with no "Recommended" word. Label agent output "Suggested by the Escalation agent (planned)". Delete J "Recommended merge both"; show "Review passed on both" in its place. - why:Aligns S1 with C, E, G and J; the engine makes no recommendation (mission.md:1158 "No independent direction/recommendation field").
- S4 - status:OPEN - action:YES - Prefilled reason - Every human act requires `reason`; finding decide requires `decision_reason`. - fix:Prefill a fixed reason per act, for example "Resumed from Needs you", with an edit link. A quick act sends the prefilled reason. - why:mission.md:1154, mission.md:1162.
- S5 - status:OPEN - action:YES - Resume target - Resume requires `target: Available | Waiting`. `Waiting` sends the node to review with no coder run and uses one rework round. - fix:Send `target: Waiting` when the last ended execution of the attempt was a reviewer execution; else send `Available`. Read the execution kind from `scheduler execution list`. Show one receipt per node for "Resume both". - why:mission.md:1155, mission.md:536, mission.md:552.
- S6 - status:OPEN - action:YES - Discard warning on an item that holds work - A Discarded node satisfies no dependency, so its dependents stay Pending. - fix:When the item holds work, the discard confirm reads "<dependent> and N more nodes stay Pending until you remove the dependency." - why:mission.md:517.
- S7 - status:OPEN - action:YES - Override warning - An override to success checks no repository and lands nothing. - fix:The override confirm reads "KanthorD marks the node Completed. The change does not land on <base branch>." - why:mission.md:497-499.
- S8 - status:OPEN - action:YES - Waits on a discarded node (scenario R) - A Pending node whose direct dependency is Discarded never runs, and no row shows it. - fix:Add scenario R: one row per Discarded node with Pending dependents, badge "Stuck · discarded dependency", acts "Remove the dependency" (`mission.dependency.remove` for each dependent) and "Discard the dependents". - why:mission.md:517; `depends_on` and `state` from `node list` (mission.md:1306) make it computable; `mission.dependency.remove` at mission.md:229.
- S9 - status:OPEN - action:YES - Filter label "Project" - "Block" collides with the state `Blocked` and the command `node block`. - fix:Rename the filter to "Project: All ▾". Hide the project label in a row when the filter names one project or inside a mission chat. - why:A mission belongs to one project (mission.md:1304).
- S10 - status:OPEN - action:YES - Summary name - The engine has no run end, and `kanthord run` is a CLI command. - fix:Rename the 07:00 "morning brief" to "Summary · since <time>" (planned). Post it at a configured time. - why:`engine/docs/cli/run.md` exists; `docs/brainstorm/scheduler-service.md` defines no run boundary.
- S11 - status:OPEN - action:YES - Plan defect badge covers 7 codes - The proposal maps only 2 plan codes. - fix:Map `criterion_unstated` -> "plan gap", `requirement_conflict` -> "plan conflict", `dependency` -> "plan dependency", `verification_context` and `verification_insufficient` -> "plan verification", `decomposition` and `oversized` -> "plan too large". - why:`docs/brainstorm/tracking-service.vocabulary.md:202`.
- S12 - status:OPEN - action:YES - Holds computed from node list - `mission.graph.get` is blocked. - fix:Compute Holds from `mission.node.list` `depends_on`. Name the direct dependent with the highest `priority`; break a tie by node id ascending. `+N` counts every other non-terminal, non-retired node downstream, direct or transitive, each once. - why:mission.md:220 (blocked), mission.md:1306.
- S13 - status:OPEN - action:YES - Mention and follow-up dedupe - A follow-up decision marks done the inbox thread of the same link. - fix:Hide a Mention row when an open follow-up proposal of the same project holds that thread in `external_links`. Show its quote inside the follow-up row. - why:mission.md:637, mission.md:703.
- S14 - status:OPEN - action:NO - Mentions on a linked thread - A mention on a thread that a node links reads `linked`, so the Mention scenario misses it. The engine stores no mention flag beside the reason. - fix:Keep Mention = card reason `mentioned`. Add a HANDOFF item under Mission Service for a mention flag on an inbox row. - why:ms.impl.md:482, mission.md:676; no UI change can fix this today.
- S15 - status:OPEN - action:YES - Sample order follows the rule - The sample places quick and older rows after non-quick or newer rows. - fix:Use the corrected sample in "Final spec", with an age key per row. - why:Section 4 rule: quick first, then oldest, then priority.
- S16 - status:OPEN - action:YES - Finding accept label - `accepted` means that the human owns the fix outside KanthorD. - fix:Label the act "Accept, I fix it". Put "Create a node in mission chat" as the third act. - why:mission.md:749.
- S17 - status:OPEN - action:YES - External text display - Quotes, PR titles, branch names, file names, stop details and URLs are external text. - fix:Render each as plain text, cut to about 140 characters. Never render Markdown or images. Show the host of each external link next to it. - why:`docs/brainstorm/architecture.md:204`, `docs/brainstorm/workbench-service.md:24`, `docs/brainstorm/HANDOFF.md:158`.

## Final spec

### Name and header

- List name: **Needs you**. Header: `Needs you · <n>`. `<n>` counts engine items; a grouped row counts each member.
- One control: `Project: All ▾`. Hide it inside a mission chat.
- Summary card above the list (planned): `Summary · since <time>`.

### Data rule

- Build each item from engine reads at render time. Store no queue row. Planned questions (P, Q) are the one exception; their chat stores them.
- Every human act sends a prefilled reason (S4).
- Render all external text as plain text, cut to about 140 characters, with the link host shown (S17).

### Row format

`Badge · Title · Project · Holds · [since <day>]`

- Badge: state and cause in at most 3 words.
- Title: node name, or the group summary for a grouped row.
- Project: hidden under a project filter and in a mission chat.
- Holds: `Holds <dependent name> [+N]` (S12). Empty in the section "Holds nothing".
- `since <day>`: only when the item is older than the start of today.

### Scenarios

| # | Scenario | Engine read that selects it | Badge | Group | Status |
|---|---|---|---|---|---|
| A | Review limit | Blocked; outcome `assessment-not-passed`, result `criterion-not-met`; Tracking cause not `plan`, stage not `verification` | Blocked · review limit | No | Built (agent change planned) |
| A2 | Verification | As A; Tracking stage `verification` | Blocked · verification | No | Built |
| B | Plan defect | As A; Tracking cause category `plan` | Blocked · plan <code> (S11) | No | Built |
| C | No verdict | Blocked; result `undetermined`; no open proposal | Blocked · no verdict | No | Built |
| D | Fix proposals | Blocked `examine` node; result `undetermined`; open proposals | Fix proposals × N | One row per assessment | Built |
| E | Merge conflict | Blocked; outcome `execution-stop` | Blocked · merge conflict | No | Built |
| F | PR not merged | Blocked; outcome `external-failed`; request end state `other` | Blocked · PR not merged | No | Built; reason line planned |
| H | Failure limit | Paused; `paused_context.rule` `failure_limit` | Paused · <stop reason> | Same project, same `last_stop` reason and code, same worker instance | Built |
| I | Turn or time budget | Paused; rule `further_work_limit` | Paused · turn budget / time budget | No | Built |
| J | Human merge | External.Requested; unresolved `pull_request` request; `landing: human` | Merge · #PR | All merges of one project | Built |
| K | Gate-file landing | Needs a read that marks a human-landing request | Land on <base branch> | No | Planned |
| L | KanthorD merge stopped | Needs a read of the stopped merge run | Merge · KanthorD stopped | With J | Planned |
| M | Follow-up | Open follow-up proposal (`mission.followup.list`) | Follow-up | One mission, 2 or more | Built |
| N | Findings | `mission.finding.undecided.list` | Findings × N | Per node | Built |
| O | Mention | Open inbox thread, card reason `mentioned`, not held by an open follow-up (S13) | Mention | No | Built |
| P | Advisor question | Planning chat question | Question | No | Planned |
| Q | Question from another chat | Chat question | Question | No | Planned |
| R | Stuck after a discard | Discarded node with Pending direct dependents | Stuck · discarded dependency | One row per discarded node | Built (S8) |

H badge words from `last_stop.reason`: `environment_failed` -> environment, `provider_failed` -> provider, `operation_failed` -> operation, `no_progress` -> no progress, null stop -> lost. Other reasons use their name with spaces.

### Open state per scenario

Each open state shows the facts, then the primary act, then the other acts.

- **A.** "Round 3 of 3 failed in attempt 1." Open report blockers of the attempt (label, name). Rationale excerpt. Primary today: "Edit in mission chat". Primary with the Escalation agent (planned): "Unblock with this change", with the diff shown first and labeled "Suggested by the Escalation agent". Others: Override as success (S7), Discard (S6).
- **A2.** As A, plus the failed command and its last output line from the Tracking verification span. Primary: "Open in mission chat". Others: Override as success, Discard.
- **B.** Plan code phrase and rationale excerpt. Line: "KanthorD does not rework a plan defect." Primary: "Fix the plan in <chat>" (unblock with change). Other: Discard.
- **C.** Rationale excerpt. Primary: "Start attempt N+1" (unblock, no change). Others: Unblock with change in mission chat, Override as success, Discard.
- **D.** Each proposal with its name, requirement excerpt and blocker labels, nothing preselected. Primary: "Approve selected (n)" (`approved_proposal_ids`). Line: "Unselected proposals are rejected." Others: Unblock, Override, Discard; each rejects all open proposals.
- **E.** Base branch and conflicting files from the conflict report evidence. Line: "No failure counted." Primary: "Restart from <base branch>" (`start_point: base_branch`), with the line "The old branch and its PR stay open." Others: "Continue on the node branch" (`start_point: node_branch`), Discard.
- **F.** PR number, repository, GitHub link. Line: "Pull request #<n> ended without a merge." Reason line (planned): "Changes requested by <reviewer>: <quote>" or "Closed". Primary: "Start attempt N+1" (unblock, `node_branch`). Others: Override as success (S7), Discard.
- **H.** Stop reason and detail, "<count> of <limit> failures", worker instance, end time of the last execution. Line: "One more failure pauses it again." Primary: "Resume after the fix" (target per S5). Others: "Open worker <instance>", Discard. Redirect lives in mission chat (block, then unblock with change).
- **I.** "<count> runs in a row hit the <turn|time> budget with no task passed." Primary: "Split in mission chat" (block, then unblock with change). Others: "Resume for one more run", Discard.
- **J.** Each PR: number, title, repository. Line: "Review passed. KanthorD does not merge (landing: human)." Primary: "Open on GitHub". Other: "Check now" (`mission.node.check`). No discard.
- **M.** Per proposal: node, terminal state (Completed or Discarded), comment author, quote, thread link. Take the quote from the inbox item `content`, else from `intake event get` of the link update. Acts per proposal: Approve, Reject. Third act: "Approve with change in mission chat". No preselection, no batch, no recommendation.
- **N.** Per finding: label, name, description excerpt, fix excerpt. Acts: "Accept, I fix it", "Dismiss", "Create a node in mission chat".
- **O.** Author, trust mark, quote, linked nodes with their states. Primary: Done. Others: Snooze (a date at most 30 days ahead), Open on GitHub.
- **P / Q (planned).** Question, asking chat, the fact that blocks it. Fixed options as buttons. The answer goes to the chat; no engine act.
- **R.** Discarded node name and its Pending dependents. Primary: "Remove the dependency" (`mission.dependency.remove` per dependent). Other: "Discard the dependents".

Receipt after an act: `<Result> · <hh:mm>`, for example "Discarded · 09:12". The act history of the mission page keeps the operation.

### Ordering and filter

1. Section "Holds work", then section "Holds nothing". Each header shows its item count.
2. Inside a section, quick items come first. An item is quick when its primary act runs in Daily in one click with no typed text. A prefilled reason counts as no typed text. "Open on GitHub" counts as quick.
3. Then oldest first. Age source: outcome `created_at` (Blocked), end of the last execution (Paused), request evidence `created_at` (Merge), proposal `created_at` (Follow-up, Fix proposals), finding `created_at`, inbox `occurred_at` (Mention), discard outcome `created_at` (R), chat time (Question).
4. Then higher priority of the held node.
5. No rank numbers. No sort control. One filter: `Project: All ▾`.

### Leave out

- Node counts and the "x of 14 done" progress bar.
- Completed nodes (daily report).
- Nodes that need no human: Executing, Waiting, Evaluating, External.Success, a `kanthord` landing in progress, a PR conflict sent back to rework.
- Pauses and blocks made by the same human.
- Inbox threads with reason `participating` or `linked`.
- Attempt history, round details, `action: no` suggestions, `record` findings.
- Full verification output and full requirement.
- Trace, claim, attempt and execution ids; operation names on buttons and receipts.
- Tokens, turns, wall time, model, cost.
- Raw external text beyond about 140 characters; Markdown and images in external text.
- Snooze for anything that is not a mention. "Skip for now" stores nothing.
- K and L rows, the F reason line, and P and Q rows until their reads exist.

### Sample data (Sat 5 Dec, 14 items, 11 rows)

Header `Needs you · 14` · filter `Project: All ▾`

**Holds work · 9**

1. `Blocked · review limit` · Add recovery codes · Acme Platform · Holds Recovery codes screen on web +2 · since Fri — age Fri 18:40, quick (agent planned).
   Open: "Round 3 of 3 failed in attempt 1." Blocker B1: the codes are stored as plain text, because the requirement names no hash. Suggested by the Escalation agent (planned): a requirement change that names argon2id, with the diff.
   Acts: [Unblock with this change] [Edit in mission chat] [Override as success] [Discard]. Discard confirm: "Recovery codes screen on web and 2 more nodes stay Pending until you remove the dependency."
2. `Merge × 2` · 2 pull requests wait for your merge · Acme Platform · Holds Password reset screen on web +1 — age 01:20, quick.
   Open: #42 Add password reset · api-repo; #47 CDN header for well-known · infra. "Review passed. KanthorD does not merge (landing: human)."
   Acts: [Open 2 on GitHub] [Check now]
3. `Paused · environment × 2` · 2 nodes paused on box-mac · Acme Mobile · Holds Release 2.4.1 regression — age 02:05, quick.
   Open: "3 of 3 failures. Environment failed: command absent." Detail: "xcodebuild: Xcode 16.2 not found". "One more failure pauses each node again."
   Acts: [Resume both] [Open worker box-mac] [Discard…]
4. `Blocked · merge conflict` · Session revoke on passkey removal · Acme Platform · Holds Web end-to-end tests for sign-in — age 03:30, quick.
   Open: "Conflict with main in src/auth/session.ts. No failure counted."
   Acts: [Restart from main] [Continue on the node branch] [Discard]. Note under the primary: "The old branch and its PR stay open."
5. `Question (planned)` · Keep the field ip_address in the export? · Acme Platform › Data export plan · Holds the Data export plan — age 06:10, quick.
   Acts: [Drop ip_address] [Keep ip_address] [Open the chat]
6. `Blocked · verification` · Backfill credential ids · Acme Platform · Holds Drop legacy TOTP columns — age 00:50, not quick.
   Open: "Round 3 of 3 failed in attempt 1." `pnpm migrate:check` failed: "212 duplicate emails".
   Acts: [Open in mission chat] [Override as success] [Discard]
7. `Blocked · plan conflict` · Remove the agent.open flag · KanthorD · Holds LB5 worker pool metrics — age 04:40, not quick.
   Open: rationale excerpt. "KanthorD does not rework a plan defect."
   Acts: [Fix the plan in Worker V3 build] [Discard]

**Holds nothing · 5**

8. `Mention` · Issue 117 · Linh: "also handle the empty list" · Acme Platform · since Fri — age Fri 23:10, quick.
   Open: Linh, trusted, quote, linked nodes: none.
   Acts: [Done] [Snooze to Mon 7 Dec] [Open on GitHub · github.com]
9. `Follow-up × 2` · 2 ended nodes got comments · Acme Platform — age 00:30, quick.
   Open: Recovery email template (Completed) · Minh: "add the Vietnamese copy" [Approve] [Reject]. Rate limit on reset request (Completed) · Linh: "limit per IP too" [Approve] [Reject]. [Approve with change in mission chat]
10. `Blocked · PR not merged` · Release notes 2.4.1 · #89 · Acme Mobile — age 02:40, quick.
    Open: "Pull request #89 ended without a merge." Reason line (planned): "Changes requested by <reviewer>".
    Acts: [Start attempt 2] [Override as success] [Discard]
11. `Paused · turn budget` · Symbolicate crash reports · Acme Mobile — age 05:20, not quick.
    Open: "3 runs in a row hit the turn budget with no task passed."
    Acts: [Split in mission chat] [Resume for one more run] [Discard]

Counts: Holds work 2+1+2+1+1+1+1 = 9. Holds nothing 1+2+1+1 = 5. Total 14.
