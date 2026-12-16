---
name: quiz
description: Quiz the human on one merged pull request to help recall. A quiz is optional and never gates a slice, a merge or a new slice. Use it after a slice merges, for the weekly spot check of a random merged pull request, or when the human asks for a quiz. Run it only in a session that did not write the pull request.
---

# /quiz

Usage: `/skill:quiz [<pull request number> | spot]`

- **With a number:** run the slice quiz of that pull request.
- **With `spot`:** run the weekly spot check of one random merged pull request.
- **With no argument:** run the slice quiz of the oldest merged pull request that has no passed quiz.

## The rules of a quiz

This skill is the only place where these rules live. `AGENTS.md` does not hold them, because a quiz is optional.

- **Optional.** A quiz helps the human recall knowledge. It never gates a slice, a merge or a new slice.
- **Slice quiz.** When the human asks, after a slice merges, an agent that did not write it asks the human three to five questions about its `one-way` decisions and its contract changes. The human passes when every answer passes.
- **Grading.** Every question has one main point worth 40 points and one to three support points that share the other 60. An answer passes with 60 points or more. After each answer, the agent gives the score and explains each missed point, and offers no retake.
- **Retake at the end.** After the last question, for each failed answer, the human either retakes it with a new question or orders a change.
- **Weekly spot check.** Once a week, an agent picks one merged pull request at random and quizzes the human in depth on it, internals included.
- **Gaps.** A gap that a quiz finds becomes a check (`AGENTS.md` rule 3) or a ruling in `AGENTS.md` or a contract.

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
- The slice plan under `.agents/plans/<plan-name>/` that the pull request names.
- Each ruling in a plan `.agents/plans/<plan-name>.md` that the pull request adds or changes.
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

## 5. Write the key of each question

Write the key of every question to `.dev/quiz/pr-<number>-key.md` before you ask the first question. Start a new file, never reuse the key of an earlier quiz. Keep it to yourself until the human answers. Grade from that file, never from memory.

The key holds the points of a full answer, 100 in total:

- **One main point, 40.** The decision or the behaviour that the question is about.
- **One to three support points, 60 shared equally.** The reason, the condition, the consequence or the way out. One support point gets 60, two get 30 each, three get 20 each.

Every point follows these rules:

- **The question asks for it.** Each support point answers a part that the words of the question name, such as why, when or what then. When the question does not ask why, the reason is not a point. Drop a point that fails this, or add a question word for its part, such as why or when. Never add the point itself.
- **The question does not state it.** No point appears in the words of the question, not as a condition, a premise or a choice. Read each question against its key, and rewrite a question that states a point.
- **It is understanding.** A point is a decision, a behaviour or a reason, never a name, a number or a spelling.
- **The source settles it.** Note its place next to it.

## 6. Ask

- Ask one question per message. Wait for the answer.
- Give no hint and no feedback before the human answers.
- "I do not know" scores 0.

## 7. Grade

Grade each answer right after the human gives it.

- A point is hit or missed, never half. It is hit when the answer states the same decision, behaviour or reason as the source. Different wording is fine.
- The score is the sum of the points hit. An answer passes with 60 or more.
- State the verdict first: `Passed, <score> of 100` or `Failed, <score> of 100`.
- Then list each point of the key: hit or missed, and its value. For each missed point, quote the source that settles it, with its place. This tells the human what they missed.
- Then ask the next question. Do not offer a retake here.

**When the human is right and the source is wrong or unclear,** the point counts as hit. Record it as a gap for step 9.

## 8. Decide the result

Grade the last answer as in step 7 first. Then show each question with its score and its verdict.

A question passes when its answer or its last retake passes. The human passes when every question passes.

Only now, for each failed answer, the human chooses one of two paths:

- **Retake.** Ask a new question about the same main point from another angle. It follows every rule of step 4, so it does not state the main point or a support point of the first key. Never repeat the first question. Write its key as in step 5, with the main point of the first key, word for word. Add it to the key file before you ask it. Ask and grade it as in steps 6 and 7.
- **Order a change.** Write the change as one line that the human can hand to a working session.

A retake that fails gets the same two paths again. An answer for which the human takes neither path stays failed, and so does the quiz.

## 9. Record the result

Write the record to a file under `.dev/`. Copy each score as you graded it in step 7. Show it to the human. Post it only after the human confirms: `gh pr comment <number> --body-file <file>`.

The first line is exactly `Quiz: passed` or `Quiz: failed`. Other sessions search for that line.

```markdown
Quiz: passed

- Kind: slice
- Date: 2026-12-07
- Questions: 4, passed: 4

1. <question>: 100, passed
2. <question>: 40, failed. Retake, <question>: 70, passed
3. <question>: 60, passed. Missed: <the missed point>
4. <question>: 80, passed. Missed: <the missed point>

Gaps:

- <what the quiz found, and the check or the ruling that closes it>
```

Write `Gaps: none` when the quiz found none.

A gap becomes a check or a ruling, as "The rules of a quiz" requires. Do not write the check or the ruling yourself. The human hands each gap to a working session.
