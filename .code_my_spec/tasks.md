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

## interview-2ad0650a

Journey: `interview-2ad0650a`, 2 stages, 6 tasks. The tests are in `browser/tests/interview-2ad0650a.spec.ts` and `tests/journeys/interview_2ad0650a.rs`. Numbering carries on at T301. Built on `desk` and `plant` as they stand; no screen part is added.

- [X] T301 [interview-2ad0650a] `plant`: `Plant::attach(opened)` reads the folder's `plant.db.port`; when `GET /travelers` at that port answers within a few seconds it returns a `Plant` with no children and `started = false`, writing and deleting nothing; otherwise none (`src/server/plant.rs`) (stage 1 running-factory-kept)
- [X] T302 [interview-2ad0650a] `plant::start` tries `attach` first, and only when nothing answers removes the stale port file and starts `harness serve` and `harness work`, with `started = true`; the port file of an answering factory is never deleted (`src/server/plant.rs`) (stage 1 running-factory-kept)
- [X] T303 [interview-2ad0650a] `desk::start`: the reply to opening a running factory says it is using the factory already running and started nothing; otherwise the reply is as now (`src/server/desk.rs`) (stage 1 running-factory-kept)
- [X] T304 [interview-2ad0650a] `plant`: the children start in a process group of their own, with a small `sh` watcher in a group of its own that waits until Foreman's pid is gone and then signals the children's group; `Drop` kills the watcher first, then the children; an attached `Plant` has nothing to stop (`src/server/plant.rs`) (stage 2 started-factory-stops)
- [X] T305 [interview-2ad0650a] `desk::close()` takes the open folder out of its lock and drops it; a SIGTERM and SIGINT handler (`tokio::signal`) started in `server::run` calls it, then exits (`src/server/desk.rs`, `src/server/mod.rs`) (stage 2 started-factory-stops)
- [X] T306 [interview-2ad0650a] Run the tests, nextest, fmt and clippy; check that no `harness` program is left from a walk; opening a different folder stops the factory Foreman started for the first and leaves an attached one alone (stages 1 running-factory-kept, 2 started-factory-stops)

Passing the two stage tests is the work.

## interview-360a9229

Journey: `interview-360a9229`, 5 stages, 8 tasks. The tests are in `browser/tests/interview-360a9229.spec.ts` and `tests/journeys/interview_360a9229.rs`. Numbering carries on at T401. Nothing new is kept; only `view` and `pages` change. The tests find a card, rail or column by its words and where it sits, and read colour, contrast, size and sideways scroll from the page, so the build must really look right.

- [X] T401 [interview-360a9229] `view`: `Board` with `lines` (name, first column, span), `columns` (station, who, step names, cards, `more_done`) built from the opened folder's config; a work at a station no line names goes in the first column (`src/server/view.rs`) (stage 1 rail-and-columns)
- [X] T402 [interview-360a9229] `view`: `Card` (name, kind, mood, words, who) using the existing "a person's step is theirs" rule; `order_cards`: waiting first, then the rest, oldest first; done works go to the last station's column, the latest five shown and `more_done` counts the rest (`src/server/view.rs`) (stage 2 work-cards)
- [X] T403 [interview-360a9229] `view`: send-backs from each kind's route `on`, only where the factory says so, the same one from several kinds once, each given a lane so overlapping ones do not pile; `back_lanes` (`src/server/view.rs`) (stage 3 send-backs-on-rail)
- [X] T404 [interview-360a9229] `view`: `HoldBoard` with who and a card for each stopped work with why it is stopped; works at the hold are in no column (`src/server/view.rs`) (stage 4 hold-and-crowd)
- [X] T405 [interview-360a9229] `pages`: the rail: bands with line names, an inline svg of dots joined by a line, one for each station, and arcs with their word at their lane's height; no script, link, form, button or field; the empty words kept (`src/server/pages.rs`) (stages 1 rail-and-columns, 3 send-backs-on-rail)
- [X] T406 [interview-360a9229] `pages`: columns (station, who, lighter steps) and cards (name, kind, state in a colour and a word; waiting stands out most, readable contrast; wrapped text, never clipped), and the hold panel below, wrapping, no sideways scroll at laptop width (`src/server/pages.rs`) (stages 1, 2 work-cards, 4 hold-and-crowd)
- [X] T407 [interview-360a9229] `pages`: meta refresh every 3 seconds, `color-scheme: light dark` with colour tokens for both, few words; drop the old text list sections (`src/server/pages.rs`) (stage 5 board-stays-current)
- [X] T408 [interview-360a9229] Run the tests, nextest, fmt and clippy; try the board by hand at 1024 and 1280 px, light and dark, eight at one station; restore `assets/tailwind.css`; write Findings in plan.md (stages 1–5)

Passing the five stage tests is the work.

## interview-cd056da3

Journey: `interview-cd056da3`, 2 stages, 4 tasks. The tests are in `browser/tests/interview-cd056da3.spec.ts` and `tests/journeys/interview_cd056da3.rs`. Numbering carries on at T501. A change to the board of interview-360a9229: only `view` and `pages` change, and nothing new is kept.

- [X] T501 [interview-cd056da3] `view::factory`: after the cards are placed and before `order_cards`, a card that is `Queued` in a column with no steps and nobody who does it becomes `Mood::Done` with the word `done`; a queued card at a station that has a step or a person stays queued (`src/server/view.rs`) (stage 1 arrived-is-done)
- [X] T502 [interview-cd056da3] `view::order_cards`: check that these cards are counted with the done ones, the latest five shown and `more_done` counting the rest (`src/server/view.rs`) (stage 1 arrived-is-done)
- [X] T503 [interview-cd056da3] `pages` `ColumnView`: take the steps out of the station head so the head holds the station name and who does it only; below the cards put a closed native `<details>` with a short `<summary>` ("steps" and their number) holding the steps in the light style; none for a station with no steps; no script, link, form, button or field (`src/server/pages.rs`) (stage 2 cards-first)
- [ ] T504 [interview-cd056da3] Run the tests, nextest, fmt and clippy; try the board by hand with fifteen works at one station where nothing runs and a station with ten steps, at 1024 and 1280 px, light and dark; restore `assets/tailwind.css` (stages 1 arrived-is-done, 2 cards-first)

Passing the two stage tests is the work.

## interview-5f53a4f7

Journey: `interview-5f53a4f7`, 3 stages, 5 tasks. The tests are in `browser/tests/interview-5f53a4f7.spec.ts` and `tests/journeys/interview_5f53a4f7.rs`. Numbering carries on at T601. A change to the board of interview-360a9229 and interview-cd056da3: only `view` and `pages` change, and nothing new is kept.

- [X] T601 [interview-5f53a4f7] `view`: `SHOWN_DONE` from 5 to 3, so the latest three done works are cards and `more_done` counts the rest; no count with three or fewer (`src/server/view.rs`) (stage 1 done-latest-three)
- [X] T602 [interview-5f53a4f7] `view`: `Column.compact`, set in `factory` after `order_cards` as more than `COMPACT_ABOVE` (5) cards shown; order unchanged, waiting on a person first, and no card dropped for being compact (`src/server/view.rs`) (stage 2 crowded-compact)
- [X] T603 [interview-5f53a4f7] `pages` `CardView`: in a compact column a card is one line, colour bar, name and state word, no kind, ellipsis if long; a waiting card keeps the person colour but no glow; a column of five or fewer is drawn as before; rows tight enough that sixteen take about the room of five full cards; no script, link, form, button or field (`src/server/pages.rs`) (stage 2 crowded-compact)
- [X] T604 [interview-5f53a4f7] `pages` `Board`: the send-back lane rows from 1.7rem to the least that still reads (about 1.1rem), the word on one line, no mark on another, station names right under the band (`src/server/pages.rs`) (stage 3 send-back-band-short)
- [ ] T605 [interview-5f53a4f7] Run the tests, nextest, fmt and clippy; try the board by hand with sixteen works waiting on one person at one station, two and three send-back lanes, at 1024 and 1280 px, light and dark; restore `assets/tailwind.css`; write Findings in plan.md (stages 1–3)

Passing the three stage tests is the work. The tester moves older tests that count five done cards (interview-cd056da3 stage 1).

## interview-ae1e1f73

Journey: `interview-ae1e1f73`, 3 stages, 5 tasks. The tests are in `browser/tests/interview-ae1e1f73.spec.ts` and `tests/journeys/interview_ae1e1f73.rs`. Numbering carries on at T701. Only `pages` and `mod` change; nothing new is kept. The tests mark the page and each card's own element, and a reload or a replaced card loses the mark, so the build must really leave what did not change alone. The test blocks the address `/screen/board` to take the board out of touch, and looks for the words "not up to date".

- [X] T701 [interview-ae1e1f73] `pages`: take the meta refresh out of `Page`; draw the shell once (head, `h1`, the quiet `#stale` note with the words "Not up to date", hidden, then `<div id="board">` holding `Board`); put a `data-id` on each unit the script may replace (each card, each column's list of cards, each station's head and steps `<details>`, the rail, the bands, the hold panel), the same on every draw (`src/server/pages.rs`) (stage 1 never-reloads)
- [X] T702 [interview-ae1e1f73] `pages::board` and `mod`: `GET /screen/board` answers the board's HTML alone, the same HTML `screen` puts in the shell, with an `ETag` from a hash of it and `Cache-Control: no-cache`, and `304` when `If-None-Match` equals it; the empty-screen words when no folder is open; add the route in `router` (`src/server/pages.rs`, `src/server/mod.rs`) (stages 1 never-reloads, 2 changes-in-place)
- [X] T703 [interview-ae1e1f73] `pages`: the one inline script (`const WATCH`): every second `GET /screen/board` with the last tag; wait while the page is hidden and ask at once when shown; on `304` do nothing at all; on `200` reconcile by `data-id`, leaving a unit with the same HTML alone, replacing only one that differs, adding, removing or moving only the cards that were added, removed or moved, replacing a station's `<details>` only if its steps changed and carrying its `open`; never navigate, never set the scroll; it sends nothing but `GET` (`src/server/pages.rs`) (stages 1 never-reloads, 2 changes-in-place)
- [X] T704 [interview-ae1e1f73] `pages`: in the script, a failed ask shows `#stale` and touches nothing else; the next good answer hides it and reconciles to the line as it now is, without a reload; the note is small and quiet in light and dark (`src/server/pages.rs`) (stage 3 out-of-touch)
- [ ] T705 [interview-ae1e1f73] Run the tests, nextest, fmt and clippy; check the page has no button, field, form or link and that its script only reads; try the board by hand: left open, a work moving, the server stopped and started, an opened station kept, and whether the chat's frame runs the script; at 1024 and 1280 px, light and dark; restore `assets/tailwind.css`; write Findings in plan.md (stages 1 never-reloads, 2 changes-in-place, 3 out-of-touch)

Passing the three stage tests is the work.

## interview-6aa71f6c

Journey: `interview-6aa71f6c`, 3 stages, 5 tasks. The tests are in `browser/tests/interview-6aa71f6c.spec.ts` and `tests/journeys/interview_6aa71f6c.rs`. Numbering carries on at T801. Only `view` and `pages` change; nothing new is kept. The name of each work is what the tests read, so the compact line must give the name the room, and a shared state must be said once above the station.

- [ ] T801 [interview-6aa71f6c] `view`: `Shared { words, count, all }` and `Column.shared`, set in `factory` after `order_cards` for a compact column only (the commonest `Card.words`, a tie to the one that comes first; `all` when every card says it), `None` otherwise; and `says_state(column, card)`, true only when the card's words differ from the shared words (`src/server/view.rs`) (stage 2 state-shared)
- [ ] T802 [interview-6aa71f6c] `pages` `ColumnView`: above a compact column's cards one small `.shared` line with `data-id="shared:{i}"` saying "all <words>" or "<n> <words>", in the colour of that state; none for a column that is not compact; no script, link, form, button or field (`src/server/pages.rs`) (stage 2 state-shared)
- [ ] T803 [interview-6aa71f6c] `pages` `CardView`: the compact line gives the name the room (`flex: 1 1 auto; min-width: 0`), shows the state only when `says_state`, and cuts the name with three dots only when it does not fit; person-waiting lines keep their place and colour; the one-line height is unchanged so sixteen lines still take about the room of five full cards (`src/server/pages.rs`) (stage 1 names-readable)
- [ ] T804 [interview-6aa71f6c] `pages` `CardView`: each compact line gets `data-id="card:{name}"` (it has none) and `title="{name}"` so hovering shows the full name; the full-size card is unchanged (`src/server/pages.rs`) (stage 3 name-on-hover)
- [ ] T805 [interview-6aa71f6c] Run the tests, nextest, fmt and clippy; try the board by hand with sixteen works waiting on one person at one station of eight, at 1024 and 1280 px, light and dark, and a mix (nine waiting, seven working); check the hover shows the full name; restore `assets/tailwind.css`; write Findings in plan.md (stages 1–3)

Passing the three stage tests is the work. The tester moves older tests that read the state words on every compact line (interview-5f53a4f7 crowded-compact).
