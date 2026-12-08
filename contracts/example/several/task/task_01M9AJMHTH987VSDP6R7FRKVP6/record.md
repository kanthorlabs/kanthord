---
version: 1
id: task_01M9AJMHTH987VSDP6R7FRKVP6
name: Add a health endpoint
label:
  worker: coder
  language: typescript
bindings:
  repository: git@github.com:kanthorlabs/example.git#main
verification:
  - pnpm run check
---

## Requirement

The server answers `GET /health` with status 200 and the body `{"status":"ok"}`.

## Criterion

The endpoint needs no token. The existing endpoints keep their behaviour.
