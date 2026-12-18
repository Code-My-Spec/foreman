# Tasks

## First: what every stage needs

- [X] T001 [foundation] Add `factory` (git, `json` feature) and `rusqlite` to `Cargo.toml`; keep the existing `server`/`web` features and structure rules (`Cargo.toml`)
- [X] T002 [foundation] Migration for `factory(config JSON)`, `step_kit(workflow, step, told, skills, mcp_servers, plugins)` and `focus` (`migrations/`)
- [X] T003 [foundation] `store`: load and save the factory config, the step kit and the focus line, on the app's database (`src/server/store.rs`)
- [X] T004 [foundation] `book`: the rules over the factory model: add line, worker, station, workflow, step, routing, hold; refuse a name already used or one that is not there; refuse a kit on a step that is not an agent's; map `actor` (`agent` is an agent, `script` is a script, anything else is a human named by the word) (`src/server/book.rs`)
- [X] T005 [foundation] `mcp`: `POST /mcp` speaking JSON-RPC `initialize`, `tools/list`, `tools/call`, `resources/read` for `ui://foreman/screen`; a refusal is `isError: true` with the rule's words (`src/server/mcp.rs`, `src/server/mod.rs`)
- [X] T006 [foundation] `view`: build the screen's data from the stored state: focus line in station order, who does each, what it is told, kit, send-backs, other lines by name, hold (`src/server/view.rs`)
- [X] T007 [foundation] `pages`: `GET /screen`, one page rendered on the server with dioxus-ssr, nothing loaded from outside, no button, input, form or link, no "agreed" mark; route added to the router and allowed by the content policy (`src/server/pages.rs`, `src/server/mod.rs`)


Passing the six stage tests is the work.

## interview-d7e76682

Journey: `interview-d7e76682`, 3 stages, 7 tasks. The tests are in `browser/tests/interview-d7e76682.spec.ts` and `tests/journeys/interview_d7e76682.rs`; the first walk's tests are already removed by the tester. Built on top of interview-0614dff8 and interview-5e2bc4e1 once both have landed, so the files named below (`folder.rs`, `desk.rs`) come from them; check the names against the code then. Numbering carries on at T201. This work removes; it adds nothing.

- [X] T201 [interview-d7e76682] Delete the first walk's journey `.code_my_spec/journeys/interview-2dc572d1.yml`, and its section and the open T017 above in this file; do not rewrite them (`.code_my_spec/`) (stage 1 no-line-in-chat)
- [X] T202 [interview-d7e76682] `mcp`: remove the fourteen line tools, `show_line` and `show_factory` from the tool list, and `LINE_TOOLS` with its refusal rule; the desk tools stay; asking for a removed one is refused as no such tool (`src/server/mcp.rs`) (stage 1 no-line-in-chat)
- [X] T203 [interview-d7e76682] Remove `book` whole, and anything that only it called (`src/server/book.rs`, `src/server/mod.rs`) (stage 1 no-line-in-chat)
- [X] T204 [interview-d7e76682] `store`: remove `load_config`, `save_config`, `load_focus`, `save_focus`; a new migration drops the `factory` and `focus` tables; keep the folder path (`src/server/store.rs`, `migrations/`) (stage 1 no-line-in-chat)
- [X] T205 [interview-d7e76682] `view` and `pages`: draw only from the opened folder's factory and its works; with no folder open show no line and ask the owner to open a factory folder; drop "Other lines" and the focus line (`src/server/view.rs`, `src/server/pages.rs`) (stages 1 no-line-in-chat, 2 folder-line-shown)
- [X] T206 [interview-d7e76682] `folder::open` reads `factory.json` afresh on each open, so an edited file shows; a folder without one is refused with the reason and nothing in it is rewritten (`src/server/folder.rs`) (stage 2 folder-line-shown)
- [X] T207 [interview-d7e76682] Run the tests, nextest, fmt and clippy: the desk tools and the screen of work are as they were; remove any `tests/common/` given that only built a line through chat tools if the tester's tests no longer use it (`src/server/givens.rs`) (stage 3 desk-kept)

Passing the three stage tests is the work.
