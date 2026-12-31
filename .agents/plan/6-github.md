# GitHub

## Objective

The owner only reviews and merges.

## Key Results

- A task of this repository goes from `available` to merged with one round of the owner's feedback, and nobody does a step by hand.
- Feedback from a person we don't trust never reaches the agent.
- Work is verified again whenever the target branch moved before KanthorD merges it.

## Supportive goals

| Key | Goal | Without it |
|---|---|---|
| `pull-request` | Open a pull request with the result and the agent's last message | The owner doesn't know what to review |
| `follow` | Follow a pull request until it is merged or closed | Someone must watch each one |
| `feedback` | Bring feedback to the agent, only from people we trust | Someone carries it by hand, or a stranger can instruct the agent |
| `up-to-date` | Update the work when the target branch moved or a check failed | Work is merged that was never verified together |
| `finish` | Finish and clean up after the merge | Branches and worktrees pile up |

## Skill changes

`task submit` and `task review` become commands, so `task run` does a whole task. `submit.mjs` and `complete.mjs` are deleted, and with them the folder `scripts/` and its exceptions in the checks.

## Not in this epic

- Other git hosts

## Open from earlier epics

| Problem | Why it waits for this epic |
|---|---|
| `create.ts` and `check.ts` stand in `scripts/` of the `kanthord` skill, which this epic deletes. They need another home, and there the code rules apply to their 972 lines. | The planning still uses them, and no earlier epic has to move them |
| `task unblock` changes only the records. Closing the pull request and deleting the remote branch of the task are done by hand. | No command calls GitHub before this epic |
| KanthorD verifies nothing when a person merges on GitHub. Such a merge is safe only while the rule of the repository requires a branch that is up to date, as the rule of `main` does today. | A person merges where KanthorD runs nothing |
| Who must approve before a merge, and whose feedback reaches the agent | The assistant reviews and merges the pull request of a task, and the owner reviews after it |

## One-way decisions

Not planned yet.

## Two-way decisions

Not planned yet.

## Stories

Not planned yet.
