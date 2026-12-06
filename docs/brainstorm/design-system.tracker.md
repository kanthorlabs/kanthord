# Design system tracker

Ruled 2026-12-06 by Ulrich: build a design system for the KanthorD UI, in five layers: tokens, atoms, molecules, organisms and templates. The build is a long refactor, so this file tracks each item on its own line.

Source of truth for the UI today: the chat-first UI preview (https://claude.ai/artifact/7ygXRmQroEkwvvNeGmhC2a) and its rulings in [HANDOFF.md](HANDOFF.md), Workbench Service. `apps` follows the same split.

## Rules for this tracker

- One line for each item. The line states the status, the item, the source component and the acceptance check.
- Status values: `planned`, `designed`, `reviewed`, `built`, `live`, `adopted`. `adopted` means that every preview component that needs the item uses it.
- An item moves to `live` only after its gates pass and the preview publish holds it. Record the publish version.
- A refactor of a preview component to use an item gets its own line under "Adoption".
- Each check that executes a generated command follows the test safety rule of HANDOFF, Root repository.

## Tokens

- planned - color: text, amber, green, link, fills, borders
- planned - color: state palette of the status icon
- planned - type scale and weights
- planned - spacing scale
- planned - radius, border width, elevation
- planned - focus ring
- planned - motion and delays (for example the 500 ms hover peek, the 200 ms close)

## Atoms

- planned - button with the impact ranks of the action rule
- planned - link and the link with a button frame
- planned - status icon (live as StatusIcon)
- planned - time element with the timestamp types
- planned - chip and pill
- planned - text input, textarea, label, field error
- planned - divider

## Molecules

- planned - sender line (live as SenderLine)
- planned - state footer (live as StateFooter)
- planned - receipt (live as Receipt)
- planned - action row
- planned - reference link line
- planned - field with label and error
- planned - agent chip (live as AgentChip)

## Organisms

- planned - cards: approval, item, schedule, question, invite, member list, evidence, handoff, result
- planned - status block and node grid
- planned - agent strip
- planned - chat header
- planned - rail

## Templates

- planned - chat page
- planned - slash command chat
- planned - setup flow (new block)
- planned - schedule page
- planned - team page

## Cross-cutting

- planned - content rules: sentence case, timestamp formats, no muted text
- planned - accessibility rules: ids from data, status and alert roles, focus moves
- planned - one usage page for each component, with do and don't examples
- planned - token gate: a check that fails when a component uses a color, size or space outside the tokens

## Adoption

No adoption line yet.
