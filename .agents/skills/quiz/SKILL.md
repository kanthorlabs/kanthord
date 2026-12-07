---
name: quiz
description: Quiz the human on one merged pull request, as AGENTS.md rule 7 requires. Use it after a slice merges, for the weekly spot check of a random merged pull request, or when the human asks for a quiz. Run it only in a session that did not write the pull request.
---

# /quiz

Usage: `/skill:quiz [<pull request number> | spot]`

- **With a number:** run the slice quiz of that pull request.
- **With `spot`:** run the weekly spot check of one random merged pull request.
- **With no argument:** run the slice quiz of the oldest merged pull request that has no passed quiz.

`AGENTS.md` rule 7 defines both kinds. Rule 6 says that a slice is done only when the human passes its quiz.

Follow the steps in order.

## 1. Check that you did not write it

A quiz from the author tests the author's framing, not the human's understanding.

If this session wrote, edited or committed any part of the pull request, stop. Tell the human to run the quiz in another session.

## 2. Pick the pull request

Use the GitHub account that `AGENTS.local.md` names, when that file exists.

- List the merged pull requests: `gh pr list --state merged --limit 200 --json number,title,mergedAt`.
- A pull request has a passed quiz when one of its comments starts with the line `Quiz: passed`. Read the comments with `gh pr view <number> --json comments`.
- For `spot`, pick the number at random: `gh pr list --state merged --limit 200 --json number --jq '.[].number' | sort -R | head -n 1`. Do not choose it yourself.

Tell the human which pull request you picked, in one line.

## 3. Read before you ask

Read every source in full. Ask nothing yet.

- The title and the description: `gh pr view <number> --json title,body,files`.
- The whole diff: `gh pr diff <number>`.
- The slice plan under `docs/slices/` that the pull request names.
- Each ruling in `docs/plan.md` that the pull request adds or changes.
- `AGENTS.md`, when the pull request changes it.

## 4. Write the questions

Keep the questions and their sources to yourself until you ask them.

**Slice quiz.** Write three to five questions. Ask only about these two things:

- The one-way decisions of the pull request.
- Its contract changes. `AGENTS.md` rule 4 defines a contract.

When the pull request holds fewer than three of these, add questions about its changes to level 1 and level 2 areas of the delegation table.

**Spot check.** Write five to eight questions. Include the internals: how a part works, what a test proves, what breaks when a line changes.

Every question follows these rules:

- **One settled answer.** The sources settle the answer. Note the exact place for yourself: a file and a line, or a section of the description.
- **Understanding, not recall.** Ask for a consequence, a reason or a behaviour. For example: "A contributor opens a pull request from the branch `fix-typo`. What happens, and where?" Do not ask for a name or a number to recite.
- **No hint.** The question does not hold its answer. Do not offer choices.
- **Stands alone.** The human can answer it without the answer to another question.

## 5. Ask

- Ask one question per message. Wait for the answer.
- Give no hint and no feedback before the human answers.
- Count "I do not know" as a wrong answer.

## 6. Grade

Grade each answer right after the human gives it.

- State the verdict first: `Correct` or `Wrong`.
- Then quote the source that settles it, with its place.
- An answer is correct when it states the same decision or behaviour as the source. Different wording is fine.
- An answer that is partly right is wrong. Name the missing part.

**When the human is right and the source is wrong or unclear,** the question does not count against the human. Record it as a gap for step 8.

## 7. Decide the result

The human passes when every answer is correct.

For each wrong answer, the human chooses one of two paths:

- **Retake.** Ask a new question about the same decision from another angle. Never repeat the first question.
- **Order a change.** Write the change as one line that the human can hand to a working session. The quiz stays failed until that change merges and a new quiz passes.

## 8. Record the result

Write the record to a file under `.dev/`. Show it to the human. Post it only after the human confirms: `gh pr comment <number> --body-file <file>`.

The first line is exactly `Quiz: passed` or `Quiz: failed`. Other sessions search for that line.

```markdown
Quiz: passed

- Kind: slice
- Date: 2026-12-07
- Questions: 4, correct: 4

1. <question>: Correct
2. <question>: Correct, on a retake
3. <question>: Correct
4. <question>: Correct

Gaps:

- <what the quiz found, and the check or the ruling that closes it>
```

Write `Gaps: none` when the quiz found none.

A gap becomes a check or a ruling, as rule 7 requires. Do not write the check or the ruling yourself. The human hands each gap to a working session.
