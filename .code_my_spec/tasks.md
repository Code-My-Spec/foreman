# Tasks

Journey: `interview-2dc572d1`, 6 stages, 17 tasks. The tests are in `browser/tests/interview-2dc572d1.spec.ts` (named "interview-2dc572d1: stage N <id>") and `tests/journeys/interview_2dc572d1.rs`. Each fails now only because `/screen` and `/mcp` are not built. Factory stays unchanged; the screen is view-only.

## First: what every stage needs

- [X] T001 [foundation] Add `factory` (git, `json` feature) and `rusqlite` to `Cargo.toml`; keep the existing `server`/`web` features and structure rules (`Cargo.toml`)
- [X] T002 [foundation] Migration for `factory(config JSON)`, `step_kit(workflow, step, told, skills, mcp_servers, plugins)` and `focus` (`migrations/`)
- [X] T003 [foundation] `store`: load and save the factory config, the step kit and the focus line, on the app's database (`src/server/store.rs`)
- [X] T004 [foundation] `book`: the rules over the factory model: add line, worker, station, workflow, step, routing, hold; refuse a name already used or one that is not there; refuse a kit on a step that is not an agent's; map `actor` (`agent` is an agent, `script` is a script, anything else is a human named by the word) (`src/server/book.rs`)
- [X] T005 [foundation] `mcp`: `POST /mcp` speaking JSON-RPC `initialize`, `tools/list`, `tools/call`, `resources/read` for `ui://foreman/screen`; a refusal is `isError: true` with the rule's words (`src/server/mcp.rs`, `src/server/mod.rs`)
- [X] T006 [foundation] `view`: build the screen's data from the stored state: focus line in station order, who does each, what it is told, kit, send-backs, other lines by name, hold (`src/server/view.rs`)
- [X] T007 [foundation] `pages`: `GET /screen`, one page rendered on the server with dioxus-ssr, nothing loaded from outside, no button, input, form or link, no "agreed" mark; route added to the router and allowed by the content policy (`src/server/pages.rs`, `src/server/mod.rs`)

## interview-2dc572d1

- [X] T008 [interview-2dc572d1] MCP tools `add_line`, `add_worker`, `add_station`, `add_workflow`, `add_step`, `add_routing`, `set_told` (`src/server/mcp.rs`) (stage 1 describe-work)
- [X] T009 [P] [interview-2dc572d1] Screen shows each station's name, who does it (agent, human or script, with a name beside the kind) and its told line, in the order said (`src/server/view.rs`, `src/server/pages.rs`) (stage 1 describe-work)
- [X] T010 [interview-2dc572d1] MCP tool `set_kit` (skills, MCP servers, plugins), refused on a human or script step (`src/server/mcp.rs`) (stage 2 agent-tools)
- [X] T011 [P] [interview-2dc572d1] Screen shows the kit under an agent's station only (`src/server/pages.rs`) (stage 2 agent-tools)
- [X] T012 [interview-2dc572d1] MCP tools `move_station`, `set_station_worker`; set_told and set_kit replace what was there; screen shows no mark of agreement (`src/server/mcp.rs`, `src/server/book.rs`) (stage 3 correct-line)
- [X] T013 [interview-2dc572d1] MCP tool `set_send_back` and its place in the stored routing; screen shows "sent back to <station>" only where one was said (`src/server/mcp.rs`, `src/server/view.rs`, `src/server/pages.rs`) (stage 4 send-back)
- [X] T014 [interview-2dc572d1] MCP tool `show_line`; screen shows the focus line in full and the other lines by name under "Other lines" (`src/server/mcp.rs`, `src/server/view.rs`, `src/server/pages.rs`) (stage 5 many-lines)
- [X] T015 [interview-2dc572d1] MCP tool `set_hold`; screen shows every line, worker, workflow, routing and the hold in the factory's words: line, station, who does it, hold (`src/server/mcp.rs`, `src/server/pages.rs`) (stage 6 full-factory)
- [X] T016 [interview-2dc572d1] A fresh database per run, so the stage walks that start on an empty database each get what they say (`src/server/mod.rs`, `tests/common/`) (stages 1-6)
- [ ] T017 [interview-2dc572d1] Write the findings on the two open points (a Dioxus page as the screen in chat; a packaged extension showing it) as `## Findings` at the end of `plan.md`, after trying each (`.code_my_spec/plan.md`)

Passing the six stage tests is the work.

# interview-0614dff8: opening a factory folder and running it, answered from chat

6 stages, 16 tasks. The tests are in `browser/tests/interview-0614dff8.spec.ts` (named "interview-0614dff8: stage N <id>") and `tests/journeys/interview_0614dff8.rs`. All six fail now because `open_folder` and the other tools are not built. The test folder is made in a temp dir (a `factory.json`, a `step.js` program as `hooks.perform`, an `up` with `--free` words, a `foreman-kit.json`) and the harness program comes from `HARNESS`. Factory stays unchanged; nothing in the folder is rewritten; the screen is view-only.

What the tests read off the screen, which the pages must keep to:
- A work's part of the page starts at its name, and the first station named after it (within 200 characters) is where it is: so a work's card names its station right after its name, and names no other station before it. The hold is the station `hold`.
- "waiting on <name>" appears in a work's card only while it waits on a person; a done work's card has neither "waiting" nor "working".
- A send-back shown on a work's card reads "sent back from <station>" (or "goes back to"), only once the work was sent back, and never on a card that was not. The factory's own send-backs (stage 1) are in the factory section, not in a work's card.
- A person's answer is a line in the work's card, next to their name.
- No button, input, select, textarea, form, link or editable thing on the page.
- A work's name must not appear on the page before its card (the factory section holds no work names).

## First: what the stages need

- [X] T018 [foundation] `just harness`: builds the factory's `harness` program from the pinned git repo into `target/harness/bin/harness`; `walk-build` and `run` call it, and `walk-run` exports `HARNESS` to it (`justfile`)
- [X] T019 [foundation] Add `ureq` to the `server` feature; migration `20261219000000_folder.sql` with `folder(id = 1, path)`; `store` loads and saves the path (`Cargo.toml`, `migrations/`, `src/server/store.rs`)
- [X] T020 [foundation] `folder`: `open(path)` reads `factory.json` into the factory's `Config` (validated), `hooks.perform`, the free hands from the folder's `up` (`--free name=n`, else one of each), and the kit from `foreman-kit.json`; refuses a missing folder, no `factory.json` (the words say `factory.json`), a bad config, no perform program; writes nothing (`src/server/folder.rs`)
- [X] T021 [foundation] `plant`: starts `harness serve --port 0` and `harness work --free ...` from `HARNESS` (else `<folder>/../factory/target/release/harness`), waits for `<db>.port`, calls `GET /travelers`, `POST /travelers`, `POST /travelers/<key>/evidence` through `ureq` on a blocking thread, stops both children when replaced or dropped; one plant held as an `Extension` (`src/server/plant.rs`, `src/server/mod.rs`)
- [X] T022 [foundation] `view`: `Screen.factory` and `WorkView`, built with `Factory::load(config, travelers)` and its `at`, `waits`, `visit`; the first walk's screen is shown when no folder is open (`src/server/view.rs`)
- [X] T023 [foundation] `pages`: draw the factory section and the works, to the rules above; the page may refresh itself with `<meta http-equiv="refresh">` if the chat honours it (`src/server/pages.rs`)

## interview-0614dff8

- [X] T024 [interview-0614dff8] MCP tool `open_folder`; the factory section on `/screen`: lines and stations in order, workers, each workflow's steps with who does each (agent, script, a person's name) and its kit, each send-back and where it goes, each kind with its route, the hold; a refusal shows no factory (`src/server/mcp.rs`, `src/server/desk.rs`, `src/server/view.rs`, `src/server/pages.rs`) (stage 1 open-folder)
- [X] T025 [interview-0614dff8] `desk::order` and MCP tool `order_work`: refused with no folder, no or unknown kind (naming the kinds), no name, a name still on the line; placed at the first operation of the kind's newest routing with `about` as its note (`src/server/desk.rs`, `src/server/mcp.rs`) (stage 2 give-work)
- [X] T026 [P] [interview-0614dff8] The works list on `/screen`: every work, its name then its station then its state, "waiting on <name>" only at a person's step (`src/server/view.rs`, `src/server/pages.rs`) (stage 2 give-work)
- [X] T027 [interview-0614dff8] Each step done shows who did it (agent, script or the person's name), how it ended and its note; the kit shown on the steps where the folder says it (`src/server/view.rs`, `src/server/pages.rs`) (stage 3 steps-done)
- [X] T028 [interview-0614dff8] `desk::answer`, `yes`, `no` refused unless the work waits at a person's step (`Factory::waits`), saying where it is; no refuses without a reason; records evidence named for the step with the outcome and note (`src/server/desk.rs`, `src/server/mcp.rs`) (stages 3 steps-done, 4 owner-step)
- [X] T029 [interview-0614dff8] MCP tools `waiting` and `show_work`; the person's answer shown as a line under their step with their name, and the work moved on or back where the line says (`src/server/desk.rs`, `src/server/mcp.rs`, `src/server/pages.rs`) (stage 4 owner-step)
- [X] T030 [interview-0614dff8] A send-back shown as "sent back from <station>" on the work's card where it came from, with the steps already done kept; none on a work that was never sent back (`src/server/view.rs`, `src/server/pages.rs`) (stage 5 send-back-run)
- [X] T031 [interview-0614dff8] A work at the hold shows the step and how it ended with its note; `retry` records the hold workflow's waiting step done; `pass` moves it to the next station after where it was held, as `./desk pass` does (read the rest of `desk` first) (`src/server/desk.rs`, `src/server/mcp.rs`, `src/server/view.rs`) (stage 5 send-back-run)
- [X] T032 [interview-0614dff8] A finished work stays listed at its last station as done with every step, who did each, how each ended and its note, and nothing that changes it (`src/server/view.rs`, `src/server/pages.rs`) (stage 6 work-done)
- [X] T033 [interview-0614dff8] Write the findings in `## Findings` of `plan.md`: whether the screen refreshes by itself, whether the chat shows the page for a hand-set-up server and a packaged extension (T017 of the first walk, still open), where the marketing factory keeps what each step is told; then run the marketing factory by hand as the proof (`.code_my_spec/plan.md`)

Passing the six stage tests is the work.
