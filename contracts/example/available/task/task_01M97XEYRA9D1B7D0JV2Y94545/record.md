---
version: 1
id: task_01M97XEYRA9D1B7D0JV2Y94545
name: Add a health endpoint
label:
  worker: coder
  language: typescript
annotation:
  issue: "12"
bindings:
  repository: git@github.com:kanthorlabs/example.git#main
externals:
  github.issue: https://github.com/kanthorlabs/example/issues/12
  github.repository: git@github.com:kanthorlabs/example.git#main
verification:
  - pnpm run check
  - pnpm run test:health
---

## Requirement

The server answers `GET /health` with status 200 and the body `{"status":"ok"}`.

## Criterion

The endpoint needs no token. The existing endpoints keep their behaviour.
