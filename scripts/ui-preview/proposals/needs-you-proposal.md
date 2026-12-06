# Design proposal: the human queue in Daily and in the mission chat (from the design sub-agent)

## 0. Engine facts that the current mock gets wrong
- B1 - action:YES - budget_end is not a block. After 3 consecutive budget_end releases (mission.further_work_limit, default 3) the node goes to Paused with paused_context.rule further_work_limit. fix: show "Paused · turn budget" with acts resume, block + unblock with change, discard. why: mission-service.md "Consecutive failure limit", mission-service.impl.md:150.
- B2 - action:YES - The rework limit counts review rounds inside one attempt, not attempts. With rework_limit = 2 the node blocks at review round 3 of attempt 1. fix: "3 review rounds failed in attempt 1". why: mission.md "Attempts, evidence and outcomes".
- B3 - action:YES - Blocked nodes cannot be paused. fix: remove "Pause node" from a Blocked item. why: mission.md "Human controls", pause rule.
- B4 - action:YES - With landing: human (default) a human merges; with landing: kanthord the Intake Service merges when required checks pass. fix: show a Merge item only for landing: human, a human landing of a branch_push, or a KanthorD merge that stopped trying. why: project.md PolicyAction landing, mission.md External-action records.
- S1 - action:YES - The engine makes no follow-up recommendation, and approval brings an external comment into agent work. fix: Approve/Reject per proposal, recommendation only from Escalation agent (planned), no batch approve. why: Untrusted text ruling in architecture.md.
- S2 - action:YES - Receipts show operation names (debug data). fix: receipt "Discarded · 09:12"; operation stays in act history on the mission page.

## 1. Name
Recommendation "Needs you". Header "Needs you · 14". Rename the 07:00 "morning brief" to "Run summary" (posted when a run ends). Alternatives: "Your turn" (game-like), "Decisions" (wrong for merge or mention). Avoid "Inbox" (collides with engine inbox_item).

## 2. Scenarios
Row: `Badge · Title · Block · Holds · [since <day>]`.
- Badge: state + cause in at most 3 words ("Blocked · review limit").
- Block: hidden under a block filter and in a mission chat.
- Holds: main signal (section 3); empty in "Holds nothing".
- since <day>: only when older than today's Daily.
Decide in Daily when the act needs no new text; open the mission chat when it needs written content. Items come from engine reads, not a stored queue row; planned questions are the exception (stored by their chat).

| # | Scenario | Trigger | Badge/title | Group | Where |
|---|---|---|---|---|---|
| A | Review limit | Evaluating -> Blocked, criterion-not-met at round rework_limit+1 | Blocked · review limit | No | Daily if a prepared change exists, else chat |
| A2 | Verification failure | as A, last round failed at verification | Blocked · verification | No | Chat |
| B | Plan defect | Blocked, rule plan_defect (requirement_conflict, criterion_unstated), no rework; rule only in Tracking | Blocked · plan conflict / plan gap | No | Chat |
| C | Undetermined review | Blocked, assessment undetermined | Blocked · no verdict | No | Daily |
| D | Fix-node proposals | examine node Blocked with undetermined + proposals (mission.proposal.list) | Fix proposals × N | one row per assessment | Daily |
| E | Merge conflict | stop conflict_unresolved -> Blocked, no failure count | Blocked · merge conflict | No | Daily |
| F | Changes requested on PR | PR check other, open PR with change request -> External.Failed -> Blocked | Changes requested · #PR | No | Daily |
| G | PR closed no merge | closed PR -> External.Failed -> Blocked | PR closed | No | Daily |
| H | Failure limit | Paused, rule failure_limit (3 consecutive stops e.g. environment_failed) | Paused · environment / provider | same block, same last_stop reason+code, same worker | Daily |
| I | Turn budget | Paused, rule further_work_limit | Paused · turn budget | No | Chat to split, Daily to resume/discard |
| J | Human merge | External.Requested, pull_request, landing human | Merge · #PR | all merges of one block | Daily |
| K | Human landing gate file | External.Requested, branch_push on base branch, touches a gate file | Land on main | No | Daily |
| L | KanthorD merge stopped | landing kanthord unresolved after 60 check rounds or final_refusal; cause only in a log warning (gap) | Merge · KanthorD refused | with J | Daily |
| M | Follow-up proposal | trusted link update on Completed/Discarded node opens Proposal (mission.followup.list) | Follow-up | one mission, 2+ | Daily approve/reject; chat for approve with change |
| N | Findings to decide | route report, undecided, open (mission.finding.undecided.list) | Findings × N | per node | Daily |
| O | Mention | inbox thread reason mentioned, open | Mention | No | Daily |
| P | Advisor question (planned) | planning chat question, no engine record | Question | No | Daily if fixed options |
| Q | Question from another chat (planned) | no engine record | Question | No | as P |

Open state per item (facts, recommended act, other acts):
- A: "3 review rounds failed in attempt 1", open blockers, failed criterion line. Recommended "Unblock with this change" with a diff from the Escalation agent (planned) -> mission.node.unblock with change; with no agent the first act is "Edit in mission chat". Others: override success, discard. Agent change is model output; human sees diff first.
- A2: plus failed command and last output line. Recommended "Add a task in mission chat". Others override, discard.
- B: cause + rationale; "KanthorD does not rework a plan defect". Recommended "Fix the plan in <chat>". Other discard.
- C: rationale. Recommended "Start attempt N+1" (unblock without change). Others unblock with change, override, discard.
- D: proposals with blocker labels. Recommended "Approve selected" -> mission.proposal.decide approved_proposal_ids. Others unblock/override/discard reject open proposals.
- E: base branch, files in conflict (last_stop.detail), "No failure counted". Recommended "Restart from main" -> unblock start_point base_branch; old branch and PR stay open. Others "Continue on the node branch" (unblock node_branch), discard.
- F: reviewer, quote ~140 chars, PR. Recommended "Start attempt N+1" (unblock node_branch; reads PR conversation, pushes to same PR). Others override, discard.
- G: closed by whom. Recommended discard. Other unblock.
- H: stop reason + detail, "3 of 3 failures", worker and owner, last run time, "one more failure pauses it again; count does not reset". Recommended "Resume after the fix" -> mission.node.resume. Others "Open worker", discard; redirect = block + unblock with change.
- I: "3 runs in a row ended at the turn budget with no task done" + repeating step. Recommended "Split in mission chat" (block then unblock with change). Others resume, discard.
- J: each PR number, title, repo, what it holds. Recommended "Open on GitHub". Other "Check now" -> mission.node.check.
- K: branch, tested commit, gate file; "Land with fast-forward or keep the KanthorD-Tested trailer". Recommended "Land, then Check now". Other "Reject" -> discard.
- L: as J.
- M: node, author and trust, quote, source thread. Approve / Reject per proposal -> mission.followup.decide; approve with change in chat. No recommendation unless Escalation agent (planned).
- N: findings label, name, description, fix. Accept or Dismiss -> mission.finding.decide; new node in chat.
- O: author, untrusted mark, quote, linked nodes with states. Recommended Done -> mission.inbox_item.done. Others Snooze (snoozed_until, max 30 days), Open on GitHub.
- P/Q: question, asking chat, blocking fact. Recommended suggested answer as option. No engine op; answer goes to chat.
Not exposed today: no live worker for Available work; unmatched pair (only checked at write time). No row until a read exists (HANDOFF under Scheduler Service).

## 3. Replacement for "unblocks N nodes"
Main signal: what the item holds, by name: "Holds Recovery codes screen on web +2". Direct non-terminal non-retired dependents; name the highest engine priority, tie by plan order; +N for the rest downstream. Rejected: time waited (same age after a night; kept as since <day>), cost spent (sunk), quick vs thought (badge shows it), release/person (no engine concept).

## 4. Ordering and filtering
Remove "By impact". Change "By block" from a sort to a filter. Default order: section Holds work, then Holds nothing; inside, quick acts first (one click, no new text), then oldest first, then higher priority. No rank numbers. One control: "Block: All ▾" filter, hidden in a mission chat.

## 5. Leave out
Node counts and "x of 14 done" progress bar; completed nodes (daily report); nodes needing no human (Executing, Waiting, Evaluating, External.Success, kanthord landing still running, PR conflict sent to rework); pauses/blocks made by the same human; participating and linked inbox threads; attempt history, round details, action:no suggestions, record findings; full verification output and full requirement; trace/claim/attempt ids and operation names on buttons and receipts; tokens, turns, wall time, model, cost; raw external text (quote cut to ~140 chars, never rendered Markdown with images, B7 rule); snooze for anything not a mention ("Skip for now" stores nothing).

## 6. Sample data (14 items, 11 rows, Sat 5 Dec)
Header "Needs you · 14" · filter "Block: All ▾"
Holds work · 9
1. Merge × 2 · 2 pull requests wait for your merge · Acme Platform · Holds Password reset screen on web +1 — #42 Add password reset · api-repo; #47 CDN header for well-known · infra. Recommended merge both. [Open 2 on GitHub] [Check now]
2. Blocked · merge conflict · Session revoke on passkey removal · Acme Platform · Holds Web end-to-end tests for sign-in — conflict with main in src/auth/session.ts, main changed 03:12. Recommended restart from main. [Restart from main] [Continue on the node branch] [Discard]
3. Question (planned) · Keep the field ip_address in the export? · Acme Platform · Holds the Data export plan — [Drop ip_address] [Keep ip_address] [Open the chat]
4. Blocked · review limit · Add recovery codes · Acme Platform · Holds Recovery codes screen on web +2 · since Fri — 3 review rounds failed in attempt 1, B1 plain text. Recommended (Escalation agent, planned) unblock with argon2id change. [Unblock with this change] [Edit in mission chat] [Override as success] [Discard]
5. Blocked · verification · Backfill credential ids · Acme Platform · Holds Drop legacy TOTP columns — pnpm migrate:check "212 duplicate emails". [Open in mission chat] [Override as success] [Discard]
6. Paused · environment × 2 · 2 nodes paused on box-mac · Acme Mobile · Holds Release 2.4.1 regression — "xcodebuild: Xcode 16.2 not found". [Resume both] [Open worker box-mac] [Discard…]
7. Blocked · plan conflict · Remove the agent.open flag · KanthorD · Holds LB5 worker pool metrics — [Open in mission chat] [Discard]
Holds nothing · 5
8. Mention · Issue 117 · Linh: "also handle the empty list" · Acme Platform — [Done] [Snooze to Mon] [Open on GitHub]
9. Follow-up × 2 · 2 comments after completion · Acme Platform — per proposal [Approve] [Reject]; [Approve with change in mission chat]
10. Changes requested · Release notes 2.4.1 · #89 · Acme Mobile — [Start attempt 2] [Override as success] [Discard]
11. Paused · turn budget · Symbolicate crash reports · Acme Mobile — [Open in mission chat] [Resume for one more run] [Discard]
