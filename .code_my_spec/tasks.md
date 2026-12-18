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

## interview-5e2bc4e1

Journey: `interview-5e2bc4e1`, 3 stages, 7 tasks. The tests are in `browser/tests/interview-5e2bc4e1.spec.ts` and `tests/journeys/interview_5e2bc4e1.rs`. Built on top of interview-0614dff8 once it has landed, so the files named below (`folder.rs`, `desk.rs`) come from it; numbering here carries on from T017 and leaves T018 onward to that work's own tasks, so renumber to follow them if they differ. This work removes; the one thing it adds is the pass line. The tests that were only about what a step is told or given, and their slides, are the tester's to remove.

- [X] T101 [interview-5e2bc4e1] New migration dropping `step_kit`; remove `load_kit` and `save_kit` (`migrations/`, `src/server/store.rs`) (stage 1 plain-steps)
- [X] T102 [interview-5e2bc4e1] `book`: remove `set_told`, `set_kit`, the agent-only kit rule and the kit going with a removed or renamed step (`src/server/book.rs`) (stage 1 plain-steps)
- [X] T103 [interview-5e2bc4e1] `mcp`: remove the `set_told` and `set_kit` tools from the list and from `LINE_TOOLS`, so calling either is refused as no such tool (`src/server/mcp.rs`) (stage 1 plain-steps)
- [X] T104 [interview-5e2bc4e1] `folder`: stop reading `foreman-kit.json` and `plugin/prompts/<step>.md`; a folder with no `factory.json` is still refused and nothing in the folder is rewritten (`src/server/folder.rs`) (stage 1 plain-steps)
- [X] T105 [P] [interview-5e2bc4e1] `view` and `pages`: drop the told line and the Skills, MCP servers and Plugins lines; a step shows its name, who does it and its send-backs; still no button, input, form, link or script (`src/server/view.rs`, `src/server/pages.rs`) (stages 1 plain-steps, 2 line-kept)
- [X] T106 [interview-5e2bc4e1] `desk::pass` records "passed on from the hold to <station>" as evidence on the work, as a retry does, and `view` and `pages` show it under the steps already done; a work never held shows none (`src/server/desk.rs`, `src/server/view.rs`, `src/server/pages.rs`) (stage 3 pass-shown)
- [ ] T107 [interview-5e2bc4e1] Run the walk-2 tests and nextest, fmt and clippy: everything else on the screen and in the tools is as it was (stage 2 line-kept)

Passing the three stage tests is the work.
