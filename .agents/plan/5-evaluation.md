# Evaluation

## Objective

A measurement shows that KanthorD finishes 90% of real tasks without human help.

## Key Results

- Each of the 3 models passes at least 27 of its 30 runs without human help.
- No run that ended as completed fails its hidden tests.
- One full evaluation costs at most $150.

## Supportive goals

| Key | Goal | Without it |
|---|---|---|
| `proof-set` | 10 real tasks with hidden tests | A pass could mean only that the task was easy |
| `runs` | Run them 3 times on 3 models, within the cost limit | One lucky run looks like proof |
| `scores` | Store scores apart from the tasks | We can't compare two versions |
| `failures` | Show why a run failed: task, model or KanthorD | We don't know what to fix |
| `improve` | Fix KanthorD until the target is met | The next epics are built on something unreliable |

## Skill changes

No step is replaced.

## Not in this epic

- Epic 6 before the target is met

## One-way decisions

Not planned yet.

## Two-way decisions

Not planned yet.

## Stories

Not planned yet.
