---
version: 1
id: evidence_01M97XEYRE88BQE94WCW644Y66
execution_id: execution_01M97XEYRE88BQE94WCW644Y64
name: pnpm run test:health
verification:
  command: pnpm run test:health
  exit_code: 1
  duration_ms: 2140
---

## Content

```
✖ GET /health answers 200
  AssertionError: 404 !== 200
```

ℹ tests 3
ℹ pass 2
ℹ fail 1
