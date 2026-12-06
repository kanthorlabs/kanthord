# UI preview harness

This folder holds the checks for the KanthorD chat-first UI preview. The preview is a design-canvas artifact: https://claude.ai/artifact/7ygXRmQroEkwvvNeGmhC2a (slug `3880d74a-9c04-45d3-8575-090b191e4507`). The artifact files are the source of truth. This folder holds no board.

## Folders

| Path | Content |
|---|---|
| `kd-ui/project/` | A local copy of the artifact folder `project/`. Git ignores it. |
| `cov.js`, `cov-baseline.json`, `cov-log.txt` | The coverage gate. It runs every check and refuses a count drop with no reason. |
| `h_*.js` | One check per area: status, schedule, sender lines, gallery, Main, Daily agents, slash commands. |
| `h_core.js` | The template expander that the checks share. It honors `KD_DIR`. |
| `h_gallery.js` | The gallery gate: G1 to G6. |
| `lens/checks.js` | Navigation, link and region checks over the boards. |
| `builderb/harness.js` | Renders every board and clicks every control. |
| `cl/static_changed.js` | Syntax check of each board script. |
| `fixtures/` | The nested import fixture. |
| `parity/` | Snapshot scripts. A snapshot records tags, attributes except `style`, handlers and text. |
| `g7/measure.js` | Measures board heights in headless Chrome with the real runtime. |
| `proposals/` | Each step proposal and each review. The next step is `proposals/muted-sweep-proposal.md`. |

## Set up

1. Install Node 20 or later. The checks use only Node built-ins.
2. Copy the artifact files into `kd-ui/project/`. With the artifact tools of Claude:
   1. Call `list_files` on the slug. Note the live `version`.
   2. Call `read_file` with `paths` for each `project/*.dc.html` file and for `project/canvas.json`.
   3. Copy each saved file to `kd-ui/project/<name>`.
3. Keep the version that you copied. You need it to publish.

## Run the checks

Run each command from this folder. Each command must pass before a publish.

```
node cov.js
node h_gallery.js
node lens/checks.js
node fixtures/nest_test.js
node cl/static_changed.js
```

- `node cov.js` prints `cov ok` on success.
- To accept an intended count drop, run `node cov.js --record --allow-drop <name.key> --reason "<text>"`. The reason goes to `cov-log.txt`.
- To run a check against another folder, set `KD_DIR=<folder>/`.

## Parity snapshots

A snapshot proves that a change keeps text, ids, aria and handlers.

1. Before you edit, copy `kd-ui/project/` to `bk-<step>/`.
2. Make the output folders: `mkdir -p parity/before-<step> parity/after-<step>`.
3. Run each runner that covers your boards against the copy, for example `KD_DIR=$PWD/bk-<step>/ sh parity/run_st.sh before-<step>`.
4. After you edit, run the same runners with `after-<step>`.
5. Diff the two folders. List each diff as intended or not.

Runners: `run_all8.sh` (Plan, PlanFresh, PlanResume, MissionChat, Team, Invite, AgentSession), `run_st.sh` (the slash boards, the Daily boards and the gallery), `run_sm.sh` (SchedulePage, SlashSchedule, SlashStatus), `run_ic.sh` and `run_daily.sh`. Read a runner to see its boards.

The snapshot drops `style`. Check style changes by reading the diff.

## Measure heights

`g7/measure.js` needs Google Chrome, React 18 UMD files and the canvas runtime.

- Set `REACT_NODE_MODULES` to a `node_modules` folder that holds `react` and `react-dom` 18.
- Set `DC_RUNTIME` to a copy of `artifact-type/dc-runtime.js`. Read it from the artifact with `read_file` and `path`.

## Rules of the work

- Each catalog entry on the Shared components board is a real component. A board imports it with `<dc-import>`.
- A board passes data objects and state flags. It never passes a style string. A component owns its styles.
- A component takes a DOM id from its data object, for example `receipt.domId`. With no id, it renders no `id` attribute.
- No muted text: no `#5d6963`, `#3c4641` or `#b9c4bd` on text. Use `#1d2421`, or a state color: amber `#9a5b12` for planned, green for done.
- A board that uses a component keeps no inline copy of it. Gate G5 checks this.
- Do not write code comments in a board.

## Step protocol

1. Design: write a proposal in `proposals/`.
2. Review the proposal with an Opus or Fable model at high effort. Do not use Sonnet for a review.
3. Build the step.
4. Review the build with Opus or Fable.
5. Fix each accepted finding.
6. Run the checks and the parity snapshots.
7. Publish, as "Publish safely" states.
8. Record each decision in `docs/brainstorm/HANDOFF.md`, in the item "Build the chat parts of `apps`".

## Publish safely

Other people edit the same artifact.

1. Call `get_artifact`. If the live version is not the version that you copied, call `list_files` and compare each sha256 with your copy.
2. If someone else changed a file that you also changed, read the live file again. Merge your change into it.
3. Publish with `publish_files`: `mode` `patch`, `shared_live` `org`, `base_version` the live version. Send only the files that you changed.
4. To delete a file, name it in `remove`.
