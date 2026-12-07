---
version: 1
id: task_01M981GB8RE1MZAT152CFPM7ZZ
name: Add a health endpoint
status: 1
label:
  worker: coder
  language: typescript
bindings:
  repository: git@github.com:kanthorlabs/example.git#main
verification:
  - pnpm run check
  - pnpm run test:health
---

## Requirement

The server answers `GET /health` with status 200 and the body `{"status":"ok"}`.

## Criterion

The endpoint needs no token. The existing endpoints keep their behaviour.
