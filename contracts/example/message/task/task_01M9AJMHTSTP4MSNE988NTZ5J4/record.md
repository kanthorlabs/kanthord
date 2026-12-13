---
version: 1
id: task_01M9AJMHTSTP4MSNE988NTZ5J4
name: Add a readiness endpoint
label:
  worker: coder
  language: typescript
bindings:
  repository: git@github.com:kanthorlabs/example.git#main
verification:
  - pnpm run check
---

## Requirement

The server answers `GET /ready` with status 200 after the database is open, and with status 503 before.

## Criterion

The endpoint needs no token.
