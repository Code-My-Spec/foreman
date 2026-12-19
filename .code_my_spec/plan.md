# Plan: Foreman

Two works, two journeys on one app:

- `interview-2dc572d1` (landed): telling Claude how the work goes. Six stages:
  describe-work, agent-tools, correct-line, send-back, many-lines, full-factory.
  Its code stays, and its tests keep passing.
- `interview-0614dff8` (this work): opening a factory folder and running it as
  it is, answered from chat. Six stages: open-folder, give-work, steps-done,
  owner-step, send-back-run, work-done.

The proof of this work is John's marketing factory at `../marketing-factory`:
three lines (plan, make, ship), eight stations, three kinds of work (post,
refresh, video), steps done by agents, scripts and John.

## Stack

- **Language and app**: Rust, one crate `foreman`, Dioxus 0.8 (fullstack),
  axum, SQLite through sqlx. Lints as the factory (`unsafe_code = forbid`, clippy
  pedantic). The commands (`just static`, `just run`, `just walk`, `just demo`)
  are the justfile's.
- **The factory library**: `factory = { git = ".../Code-My-Spec/factory", features = ["json"] }`,
  used as it is and not changed ("Factory should remain pure"). Foreman links
  it for its model and, read only, for its rules (`Factory::load`, `at`,
  `waits`, `steps`, `latest`).
- **How a folder is run (decided from the code, as the folder's own `./up`
  does it)**: Foreman starts the library's own program as two child processes,
  `harness serve <folder>/factory.json --db <db> --port 0` and
  `harness work --url http://127.0.0.1:<port> --name foreman --free <worker>=<n> ...`.
  The folder's `hooks.perform` program (`step.py` in the marketing factory) then
  does each step, exactly as today. Foreman writes nothing into the folder's
  config, program or plugin; it never edits `factory.json`.
  - The harness program: `HARNESS` in the environment, else
    `<folder>/../factory/target/release/harness` (what `./up` uses). A
    `just harness` recipe builds it from the pinned factory repo into
    `target/harness/bin/harness` and `walk-build` and `run` call it first, so
    the tests have it. A missing program is refused with those words.
  - The state: the harness's own database, `<folder>/plant.db` (as `./up`), so
    work already on the line shows. A test's folder is a temp folder, so it is
    a fresh one.
  - The free hands per worker (`--free researcher=2 ...`): read, without
    writing, from the folder's own `up` script's `--free name=n` words; with no
    `up`, one of each worker. This is "as many as the factory's own workers
    allow".
  - Foreman reads the line and the work from the harness's HTTP: `GET /config`,
    `GET /travelers`; it changes work only through `POST /travelers` (an
    order), `POST /travelers/<key>/evidence` (the owner's answers and the
    hold's). That is what `./desk` does. The harness is the only thing that
    moves work.
- **The screen**: one Dioxus component tree rendered on the server
  (`dioxus-ssr`) to one self-contained HTML page: styles inline, nothing
  loaded from outside, no script, no link, no form, no button, no field.
  `GET /screen` and the resource `ui://foreman/screen`.
- **How Claude changes things**: the MCP server at `POST /mcp`. Every change
  is a tool; the screen has no way to change anything. The chat takes the place
  of the folder's `./desk`.
- **Browser tests**: Playwright (`browser/`), driven by the Rust journey tests in
  `tests/journeys/` through `common::walk`. A test's folder is a small factory
  made in a temp dir by `tests/common` (a `factory.json` with two lines, a
  person's step, a script step that sends back, and a `step` program that does
  the agent and script steps from a script of answers): the marketing factory's
  own steps need Claude, accounts and a network, so the tests use a small folder
  of the same shape, and the real marketing factory is the by-hand proof.
  `just walk-run tests/<journey>.spec` runs one. No stage depends on today's date.
- **Dependencies added**: `ureq` (to call the harness; run on a blocking thread,
  never on the async executor).
- **Tried first, by the builder** (the Open points; neither changes what the
  tests check):
  1. whether the screen can show work moving without a reload. Try a page
     refresh that is a header or a `<meta http-equiv="refresh">` (neither is a
     script, link or control); if the chat's screen does not honour it, the
     page is as it is on the next look, which `steps-done` allows.
  2. whether the chat shows a Dioxus page as `ui://foreman/screen` for a
     hand-set-up local server, and whether a packaged desktop extension does
     the same (first walk's two open points; T017 there was left open).
  Findings are written in `## Findings` below.
- **Later (not built)**: installing Foreman in the app; Foreman doing a step
  itself; changing an opened factory's line from chat; the folder's own
  `desk out`, `dates`, `posted`, `diff` helpers (they are the folder's program,
  not the owner's words here); a restart reopening a running line mid-step.

## The actor, as before

`Step.actor` is a free word to the engine. Foreman reads it everywhere as:
`agent` is an agent; `script` is a script; anything else is a person, and the
word is the person's name (`john`); `human` alone is a person with no name.

## Structure

Dependencies point one way: `pages` and `mcp` call `desk` and `view`; `desk`
calls `plant`, `folder`; `view` reads `folder` and the harness's answers; the
first walk's `book` and `store` are untouched. Pages never touch the database
or the harness.

New, in `src/server/`:

1. **`folder`** (`folder.rs`): reads a factory folder and nothing else, never
   writes. `open(path) -> Opened` where `Opened { path, config: Config,
   perform: Vec<String>, free: Vec<(String, usize)>, kit: Vec<StepKit> }`.
   Refuses, with its reason: a folder that does not exist; no `factory.json`;
   a `factory.json` that does not parse or that fails `Config::validate`
   (the factory's own message); no `hooks.perform` ("nothing a loop can do").
   The kit, a step's skills, MCP servers, plugins and what it is told: from
   `foreman-kit.json` in the folder if it has one (a list of
   `{workflow, step, told, skills, mcp_servers, plugins}`), else from
   the folder's own `plugin/` where it says them (the builder reads the marketing
   factory's `plugin/` and `README.md` to settle which file says what it is
   told and which skills a step gets, and records it in Findings); a step with
   none shows none. Skills and the rest only on an agent's step, as in the first
   walk.
2. **`plant`** (`plant.rs`): the running harness. `start(&Opened) -> Plant`
   (spawns `serve` then `work`, waits for `<db>.port`, kills both when dropped
   or replaced), `config()`, `travelers()`, `order(kind, key, station, note)`,
   `evidence(key, [Evidence])`. One `Plant` at a time, held in an
   `Extension<Arc<Mutex<Option<Plant>>>>`; opening another folder stops the
   first. It is the only module that talks to a process or the network.
3. **`desk`** (`desk.rs`): the rules the chat's `./desk` kept, once. A work is
   its key (the name the owner gave).
   - `open_folder(path)`: `folder::open`, `plant::start`, remember the path
     (table `folder`).
   - `order(kind, name, about)`: refused when no folder is open; with no or an
     unknown kind, saying which kinds there are (`config.routings` kinds);
     with no name; when that name is on the line and not finished ("already on
     the line"); when that name finished as another kind (the engine keeps the
     first kind, so say so). Else `plant::order` at the first operation of the
     kind's newest routing, with `about` as the note.
   - `waiting()`: every work parked at a step that is a person's
     (`Factory::waits`), with what it wants (the step's name and note, the
     last notes), and every work at the hold with why.
   - `answer(name, outcome, note, file)`: only when the work is parked at a
     step that is a person's (`waits(key)`; else refused: "it is at X, not
     waiting for that"). Records evidence named for that step with the outcome
     (`done` for yes, `rejected` for no with a reason, or the folder's own word
     such as `retake`) and the note. `file` (a plain file name, no separators)
     with `text`, if given, is first saved as `work/<name>/<file>` in the folder,
     which is how `./desk answer` gives its dictation. `yes` and `no` are
     `answer` with `done` and `rejected`; `no` with no reason is refused.
   - `at_hold(name, retry|pass, note)`: only for a work at the hold; `retry`
     records the hold workflow's `resolve` step done, as `./desk retry` does,
     which sends it back where it was; `pass` is as `./desk pass` (the builder
     reads the rest of `desk`) and sends the held draft on.
   - `show_work(name)`: the work's whole evidence as words.
   A step of an agent or a script is never answered here: the chat's Claude
   does no step; the harness and the folder's program do.
4. **`view`** (extended): `Screen` gains `factory: Option<FactoryView>`:
   - the folder's name; every line with its stations in order, each with its
     worker and kind (person or not); the workers; each workflow's steps with
     who does each (kind of actor, a person's name), its kit, and where each
     send-back goes; each kind of work with its route (operation order, and
     each operation's send-backs); the hold (worker, workflow).
   - `works: Vec<WorkView>`, every work on the line: name, kind, station,
     state (`waiting`, `working`, `waiting on you`, `at the hold`, `done`), the
     person it waits on, the steps done with who did each, how each ended and
     its note, a person's answer as a short line, and each send-back shown on the
     station it came from. Built with `Factory::load(config, travelers)`, using
     `at`, `waits` and `visit`; a done work stays listed with every step.
   When a folder is open the screen shows it; with none the first walk's line
   is shown as before.
5. **`pages`** (extended): draws the factory view and the works. Still reads
   only `Screen`; still no `button`, `input`, `form`, `a` or `script`.
6. **`mcp`** (extended): new tools `open_folder` (path), `order_work` (kind,
   name, about), `waiting`, `show_work` (name), `answer` (name, outcome?, note?,
   file?, text?), `yes` (name), `no` (name, why), `retry` (name, why?), `pass`
   (name). A refusal is returned as the reason and changes nothing. The first
   walk's tools stay; on an opened factory they are refused with "this
   factory's line is its folder's: change it there" (changing it is Later).
7. **`main`/`mod`**: `--db`/`DATABASE_URL`, as now; the plant extension; on
   start, reopens the remembered folder if it is still a factory.

## Data

In Foreman's database (a new migration `20261219000000_folder.sql`):

- `folder(id = 1, path)`: the folder opened, so a restart reopens it.

Everything else is the harness's: its `travelers` table (a work, its station,
state, parked, and its evidence, each with the step, how it ended, its note,
who ran it) in `plant.db`. Foreman keeps no copy of it.

## Pages

- `GET /screen`: the only page. With a folder open: the factory (lines with
  stations, workers, workflows' steps with who does each, kit, send-backs,
  kinds with routes, the hold), then "Work" listing every work with its
  station and state; each work shows its steps with who did each, how each
  ended and its note, a person's answer in a short line under their step,
  send-backs on the station they came from, "Waiting on <name>" for a
  person's step, "At the hold: <step> <how it ended>", "Done" with every step
  at the last station. No controls and no mark that anything is "right".
- `POST /mcp`: Claude's tools. `ui://foreman/screen`: the same page.

## Stages to modules

| Stage | Where it happens |
|---|---|
| open-folder | `open_folder` (`folder`, `plant`); the factory view on `/screen`; refusals for a missing folder, no `factory.json`, bad config, no program; nothing written in the folder |
| give-work | `order_work` (`desk::order`); work at its first station on `/screen`; refusals for no or unknown kind (naming the kinds), no name, a name still going; many at once |
| steps-done | the harness and the folder's program do the steps; `view` shows who did each, how it ended, the note; kit shown; `answer` refused for a step that is not the one waited at; the page refreshes by itself where it can |
| owner-step | `waiting`, `answer`, `yes`, `no`; the work "Waiting on <name>" until `answer`; the answer shown under the step |
| send-back-run | the harness sends back by the line's `on`; `view` shows the send-back on the station it came from and none elsewhere; `retry` and `pass` at the hold, shown |
| work-done | the work finishes at its last station and stays listed, done, with every step, and nothing on the page changes it |

## Findings

(To be written by the builder when the two things in "Tried first" are known.)

---

# Plan: interview-d7e76682, Foreman is only the screen of an opened folder and the chat in place of its desk

This work removes. It is built on top of interview-0614dff8 (open a factory
folder and run it) and interview-5e2bc4e1 (a step is only its name, who does it
and where it sends work back), both of which must have landed first: the
modules `folder`, `desk` and `plant` below come from them, and what 5e2bc4e1
takes out (the told and kit) is already gone when this starts. If 5e2bc4e1 is
not yet built when this is, the order is still the same: it first, this after.
The stack, the one test command (`just walk-run`, `just check`) and the page
(`GET /screen`, no control of any kind) are unchanged. Three stages:
no-line-in-chat, folder-line-shown, desk-kept.

## Structure

Foreman is two things: the screen of an opened folder's factory and its work,
and the chat's tools that stand in for the folder's `./desk`. A line is changed
only by editing the folder's `factory.json`.

- **`book`** (`src/server/book.rs`): removed whole: `add_line`, `remove_line`,
  `add_worker`, `add_station`, `remove_station`, `move_station`,
  `set_station_worker`, `add_workflow`, `add_step`, `remove_step`,
  `add_routing`, `set_send_back`, `set_step_send_back`, `set_hold`, the focus
  rules and the validation that guarded them. Whatever the screen still needs
  from it (reading the opened folder's `Config`) lives in `folder`.
- **`store`** (`src/server/store.rs`): drops `load_config`, `save_config`,
  `load_focus`, `save_focus`. A new migration drops the tables `factory` and
  `focus` (the old migrations are not edited). It keeps only the folder path
  of the opened folder (`load_folder`, `save_folder`), as walk 2 has it.
- **`folder`** (`src/server/folder.rs`): `open(path)` is the one place a line
  comes from: it reads `factory.json` through the factory library, refuses a
  folder without one saying why, rewrites nothing. Opening again reads the file
  again, so an edit shows.
- **`view`**, **`pages`**: the screen is built only from the opened folder's
  factory and its works. With no folder open it shows no line and the words
  "Open a factory folder" for the owner to tell Claude. The "Other lines"
  list and the focus line of walk 1 go; every line of the folder's factory is
  shown, as walk 2 shows it. Still no button, input, form, link or script.
- **`mcp`** (`src/server/mcp.rs`): the tool list is `open_folder`,
  `order_work`, `waiting`, `show_work`, `answer`, `yes`, `no`, `retry`,
  `pass`. The fourteen line tools (and `show_line`, `show_factory`, which show
  a line made in chat) are not tools: asking for one is refused as no such
  tool. `LINE_TOOLS` and its "refused once a folder is open" rule go, since
  there is nothing left for them to guard.
- **`desk`**, **`plant`**: unchanged.

## Data

Only a removal: the `factory` and `focus` tables go. Foreman keeps the opened
folder's path and nothing else of its own; the factory is the folder's, and
the works are the harness's.

## Pages

`GET /screen` only, as before, now drawn only from an opened folder. No other
page.

## What is deleted

- The first walk's journey `.code_my_spec/journeys/interview-2dc572d1.yml`,
  its `tests/journeys/interview_2dc572d1.rs` and
  `browser/tests/interview-2dc572d1.spec.ts`, and its slides: deleted, not
  rewritten. The builder deletes the journey file and the tasks of that
  journey; the tests are the tester's to delete, and the builder does not touch
  `browser/` or `tests/`.
- In the walk-2 tests, the parts that only set a line up through chat tools
  (any `tell('add_line', ...)` and the like) are the tester's to change to
  open a folder instead. Slides about a line made in chat go with them; every
  slide about an opened folder and its work stays.
- `tests/common/` givens that only build a line through chat tools go with the
  tests that used them.

## Stages to modules

| Stage | Where it happens |
|---|---|
| no-line-in-chat | `mcp` lists no line tools; `store` and `book` keep no line; `pages` with no folder open |
| folder-line-shown | `folder::open` reads `factory.json` again on each open; `view` and `pages` draw it |
| desk-kept | `mcp` tools and `desk`, as walk 2 has them; the walk-2 tests stay green |

## Findings

None new. What walk 2 left open (the chat showing the page, the screen refresh,
the marketing factory run by hand) is still open.

---

# Plan: interview-2ad0650a, Foreman leaves a running factory alone and stops only the factory it started

Two changes in how an opened folder's factory is run, nothing else. The stack,
the one test command (`just walk-run`, `just run`), the page (`GET /screen`,
no control of any kind) and the tools are unchanged; no screen part is added.
Built on the modules `desk` and `plant` as they stand. Two stages:
running-factory-kept, started-factory-stops.

## Structure

- **`plant`** (`src/server/plant.rs`), the one module that talks to a process
  or a network, gains two things:
  - `Plant::attach(opened)`: reads the folder's `plant.db.port`; when it holds
    a port and `GET /travelers` on 127.0.0.1 at that port answers (a short
    timeout, a few seconds), it returns a `Plant` over that port with no
    children and `started = false`. It writes and deletes nothing. When there
    is no port file, or nothing answers, it returns none.
  - `Plant::start(opened)` tries `attach` first. Only when nothing answers does
    it remove the stale port file and start `harness serve` and `harness work`
    as it does now, with `started = true`. The port file of a factory that
    answers is never deleted, and nothing else in the folder is rewritten.
  - A `Plant` that attached has no children, so dropping it stops nothing: a
    factory Foreman did not start is never stopped by it.
- **Stopping what Foreman started**, in `plant`, three ways, so it holds
  however Foreman ends:
  1. `Drop` kills and waits for the children, as now. It runs when a different
     folder is opened (`desk::start` drops the old open one first, which stops
     the factory Foreman started for it and leaves an attached one alone) and
     when Foreman closes in order.
  2. `desk::close()` takes the open folder out of its lock and drops it. A
     handler for SIGTERM and SIGINT (`tokio::signal`, started in
     `server::run` inside the serve closure) calls it, then exits. This is
     what `just walk-run` (`kill $!`) and a stopped service send.
  3. A watcher for an end that runs nothing (SIGKILL, a crash): the children
     start in a process group of their own (`CommandExt::process_group`), and
     with them a small `sh` watcher in a group of its own that waits until
     Foreman's pid is gone and then signals the children's group
     (`kill -TERM -- -<group>`). `Drop` kills the watcher first, so it never
     signals a group that was stopped in order.
- **`desk`** (`src/server/desk.rs`): `start` says in its reply, when the
  factory was already running, that Foreman is using the factory already
  running and started nothing, and otherwise says what it says now. The
  reply is the only place the person is told; `view` and `pages` are
  unchanged.
- **`mcp`**, **`view`**, **`pages`**, **`folder`**, **`store`**: unchanged.

## Data

Nothing new is kept. Whether a factory was started by Foreman lives only in the
running `Plant` (`started`); the folder's `plant.db` and `plant.db.port` belong
to the factory, and Foreman only reads the port.

## Pages

None added or changed: `GET /screen`, drawn as before from the running
factory, whether Foreman started it or found it.

## Stages to modules

| Stage | Where it happens |
|---|---|
| running-factory-kept | `plant::attach` and the order in `plant::start`; `desk::start`'s reply; the port file never deleted while it answers; stopping Foreman (a `Plant` with no children) leaves it running |
| started-factory-stops | `Plant` `Drop`; `desk::close` and the SIGTERM/SIGINT handler in `server::run`; the process-group watcher for SIGKILL; opening a different folder drops the old `Plant` |

## Findings

Not tried here. What earlier walks left open (the chat showing the page, the
screen refresh) is still open. The marketing factory is the real case to try by
hand: kept running by its own `./up`, open it from Foreman, and see nothing
second starts and its `./desk` still works; then stop Foreman and see it still
answers.

# Work `interview-360a9229`: the screen as a board

One journey, five stages: rail-and-columns, work-cards, send-backs-on-rail,
hold-and-crowd, board-stays-current. Nothing is added to what is kept, to the
desk's tools or to `mcp`. Only how the screen is made changes.

## Stack

Unchanged: Rust, Dioxus SSR on the server, one self-contained HTML page
(`GET /screen`, `ui://foreman/screen`). The page has no script, no link, no
form, no button, no field. Inline `<style>` and inline `<svg>` only (an svg is
a drawing, not a script). The factory library is not touched. Browser tests:
Playwright through the Rust journey tests, `just walk-run tests/<journey>.spec`,
as before; no stage depends on the date. A test's small factory gets enough
stations, a send-back and eight works at one station from `tests/common` (the
tester's).

- **Keeping current**: `<meta http-equiv="refresh" content="3">` in the head.
  It is not a script and keeps the page's place; a few seconds is the owner's
  answer. If the chat's frame ignores it, the page is current on the next look;
  recorded in Findings (the open point is the builder's to try).
- **Light and dark**: CSS custom properties with `color-scheme: light dark` and
  `@media (prefers-color-scheme: dark)`. No switch.
- **Taken from the mocks** (`design/mock.html` rail, `design-kanban/mock.html`
  cards): the colour tokens and band/rail/card shapes. Only waiting-on-a-person
  is loud (amber tint, glow, a pulse on its dot, `prefers-reduced-motion` stills
  it); working is blue, done is green, the hold is red. Marketing words from
  the mocks are not copied.

## Structure

Dependencies as before: `pages` calls `desk` and `view`; `view` is plain data
and reads `folder`. Nothing new.

1. **`view`** (`view.rs`) owns what the board shows, as data, with the rules once:
   - `FactoryView` gains `board: Board`; `workers`, `workflows`, `kinds` fields
     are dropped from the page (kept only if `mcp`/`desk` use them; otherwise
     removed with their view types).
   - `Board { lines: Vec<BandView>, columns: Vec<Column>, backs: Vec<BackView>, back_lanes: usize, hold: HoldBoard }`.
     - `BandView { name, from, span }`: a line's name over its stations' columns.
     - `Column { station, who, steps: Vec<String>, cards: Vec<Card>, more_done: usize }`.
       `who` is the station's worker (`nobody` when none). `steps` are the names
       of the steps of the workflow the station runs (the first kind's route that
       has the station), shown lighter.
     - `Card { name, kind, state: Mood, words, who }`. `Mood` is `Working`,
       `Waiting`, `Done`. `words` is "working", "waiting on <name>"
       or "waiting on you", "done"; `who` the person for `Waiting`.
       The rule that says a person's step is theirs is the existing one in
       `work()`; it is not copied.
   - Order in a column (`order_cards`): waiting cards first, then the rest, each
     group by `position` (oldest first). Done cards sit in the last station's
     column: the last station of the last line; only the latest five (highest
     `position`) become cards, `more_done` is the count of the rest.
   - Works not at the hold are placed by `station`; a work at a station no line
     names (a broken folder) is placed in the first column rather than lost.
   - Send-backs (`backs`): from `Stop.goes_back` of each kind's latest route,
     only where the factory's own `on` says so and the target is a station of a
     line; the same (from, to, outcome) from several kinds is one. Each gets a
     `lane` by greedy interval colouring over the columns it spans, so two that
     overlap take different lanes; `back_lanes` is the lane count. The label is
     the outcome word.
   - `HoldBoard { who, stopped: Vec<StoppedCard> }` where a card is
     `{ name, kind, why }`, `why` the existing "step ended verdict: note" text
     from `work()` (`stopped`). Works at the hold are not in any column.
2. **`pages`** (`pages.rs`) draws it, nothing else:
   `Page` (head: meta refresh, viewport, `<style>`), `Rail` (bands row; an
   inline `<svg>` row of dots joined by a line, one dot for each column, with
   one arc for each `BackView` at its lane's height and its word on the arc;
   the svg `viewBox` is in column units so it stays aligned with the grid
   whatever the window), `ColumnView` (station name, who, light steps list,
   cards), `CardView`, `HoldPanel`. The empty screen keeps the words "No factory
   is open. Ask Claude to open a factory folder." Few words: no headings
   beyond the station, line and hold names; the screen's title is "Foreman".
   Styles are a `const STYLE` string in `pages.rs` (or `style/`, if the build
   already includes it inline).
3. **`desk`, `mcp`, `plant`, `folder`, `store`**: unchanged, except that
   `view::factory` is still the one call `desk`/`pages` make.

### Layout rules (for fitting and crowding)

- The board is a CSS grid, `grid-template-columns: repeat(N, minmax(8.5rem, 1fr))`,
  so it uses the window's width. Bands and the rail are rows of the same grid.
  Cards wrap their text (`overflow-wrap: anywhere`), so a long name never widens
  a column. Only when N columns cannot fit at their minimum does the page scroll,
  and then only the board, not the hold.
- A column is a vertical flex stack with a gap; a card is compact (name and
  kind on one row, the state word below), so eight at one station read in
  order, the waiting ones on top. No inner scrolling and no truncation.
- The hold is a panel below the board, apart, dashed border, with its own
  `grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr))`: it wraps, so it
  never needs a sideways scroll on a laptop width (about 1280 px, also checked
  at 1024).

## Data

Nothing new is kept. No table, no migration. The board is made from the harness's
`/config` and `/travelers` every time the page is asked for.

## Pages

`GET /screen` is the only page: the board for the open folder, or the empty
words. `ui://foreman/screen` serves the same HTML. The page is current for a few
seconds at a time by its meta refresh.

## Stages to modules

| Stage | Where it happens |
|---|---|
| rail-and-columns | `view::Board` (`lines`, `columns`, `steps`, `who`); `pages` `Rail`, `ColumnView`; empty screen words |
| work-cards | `view::Card`, `order_cards`, done cap in the last column and `more_done`; `pages` `CardView` |
| send-backs-on-rail | `view::backs` and its lanes; `pages` `Rail` arcs (svg) |
| hold-and-crowd | `view::HoldBoard`; `pages` `HoldPanel`; grid and stack rules above |
| board-stays-current | meta refresh in `Page`; colour tokens and `prefers-color-scheme`; no script, link, form, button or field; `desk` never writes the folder |

## Tests this changes

Earlier journeys' tests that read the old text list ("Line x", "Workflow x",
"Kind of work", "sent back from ... to ...", the per-step rows) are the tester's
to move to the board; the words that stay are the station names, a person's
name in "waiting on <name>", "done", the hold's why, and the empty-screen words.
`show_work` still lists a work's steps and notes in chat, so that detail is not
lost, only moved off the screen.

## Findings

Not tried yet. To try by the builder: whether the chat's frame honours the meta
refresh; how the board reads at 1024 and 1280 px, in light and dark, with the
eight-at-one-station case (the owner's real factory).

---

# interview-cd056da3: finished work says done, and the cards come first

A change to the board built in interview-360a9229. Same stack, same modules, no new data: `src/server/view.rs` and `src/server/pages.rs` only.

## Structure

1. **`view::factory`** (arrived-is-done). `card_of` says `queued` for a work with no step to run. That is right at a station that has a step waiting to run, and wrong at a station where nothing runs. After the cards are placed and before `order_cards`, a card still `Queued` in a column with no steps (`column.steps` empty) and nobody who does it (`column.who` is `None`) becomes `Mood::Done`, with the word `done`. A work at a station that has a step, or a person, is untouched, so `queued` stays right there. `order_cards` then already counts those cards with the done ones: the latest `SHOWN_DONE` (5) are cards and `more_done` counts the rest. The rule lives in `view`, once; `pages` draws a done card as it does any other.
2. **`pages` `ColumnView`** (cards-first). The station's steps leave the head. The head holds the station name and who does it only, so every column's head is the same height and the cards start right under it, level across columns. A station with steps gets, below its cards in the same column, a native `<details>` with a short `<summary>` (the word "steps" and their number) and the steps inside it, in the light style the steps already have. It is closed when the page is drawn. A station with no steps gets nothing. No script, link, form, button or field is added: opening is the browser's own.
3. `desk`, `mcp`, `plant`, `folder`, `store`: unchanged.

## Data

Nothing new is kept.

## Pages

`GET /screen`, as before. The meta refresh redraws the page every few seconds and closes an open station each time; that is accepted for a page that is for looking, and is the reason the steps sit below the cards and not above them.

## Stages to modules

| Stage | Where it happens |
|---|---|
| arrived-is-done | `view::factory` (the done rule for a column where nothing runs), `view::order_cards` (latest five and the count); `pages` `CardView` |
| cards-first | `pages` `ColumnView` (head without steps; steps folded in `<details>` below the cards); the grid rows already put the cards in one row under the heads |

## Tests this changes

None of the older journeys read the steps on the screen since they moved to `show_work` in chat. A test that reads a station's steps from the head must open the station first.

## Findings

Not tried yet. To try by the builder: the owner's marketing factory (fifteen works at `measured`, an edit station with ten steps), light and dark, 1024 and 1280 px; and whether the refresh closing an open station is a nuisance.

---

# interview-5f53a4f7: the board fits a crowded factory

A change to the board built in interview-360a9229 and interview-cd056da3. Same stack, same modules, no new data: `src/server/view.rs` and `src/server/pages.rs` only. The owner dropped "a station stays open when the board refreshes" (round 1), because another request stops the page reloading at all; the meta refresh stays here as it is.

## Structure

1. **`view`** (done-latest-three, crowded-compact). `SHOWN_DONE` becomes 3: of the done works only the latest three are cards and `more_done` counts the rest; with three or fewer there is no count. `Column` gains `compact: bool`, set once in `factory`, after `order_cards`, as `cards.len() > COMPACT_ABOVE` with `COMPACT_ABOVE = 5`, counting the cards that are shown. The rule lives in `view`; `pages` only draws what it is told. Order is unchanged: waiting on a person first, then the oldest first, so in a compact column the person's cards still come first. No card is ever dropped for being compact; only done cards are counted away.
2. **`pages`** (crowded-compact). `CardView` takes the column's `compact`. A compact card is one line: the colour bar of its state, the work's name and its state in a word, no kind, one line with an ellipsis if too long, tight padding. A waiting card in a compact column keeps the person colour (tint, border, bar, bold word) but loses the glow and the larger word, so rows do not run into each other. A column of five or fewer draws cards as before. The compact gap and row height are chosen so sixteen rows take about the room five full cards take. The board's rows still put the hold below the columns; with compact columns it comes into view without a long scroll.
3. **`pages`** (send-back-band-short). The rows for the send-back lanes go from 1.7rem to the least that still reads (about 1.1rem, the 11px word on one line with line height 1); the arc keeps its word on its own lane so none lies on another (`view::backs_of` and its lanes are unchanged). The station names, in the next row, start right under the last lane.
4. `desk`, `mcp`, `plant`, `folder`, `store`: unchanged. No script, link, form, button or field is added.

## Data

Nothing new is kept.

## Pages

`GET /screen`, as before.

# interview-ae1e1f73: the board changes in place and never reloads itself

A change to the board built in interview-360a9229 and shaped by interview-cd056da3. Same stack, same modules, no new data. Three stages: never-reloads, changes-in-place, out-of-touch. Only `src/server/pages.rs` and `src/server/mod.rs` change; `view`, `desk`, `mcp`, `plant`, `folder` and `store` do not.

## Stack

Unchanged (Rust, Dioxus SSR, Playwright through `just walk-run`; no stage depends on the date). What changes is how the page keeps current.

- The `<meta http-equiv="refresh">` is taken out. Nothing reloads the page, ever.
- One small inline `<script>` is added, and it only reads: it asks `GET /screen/board` and puts the answer into the page. It sends nothing and writes nothing. The board still has no button, field, form or link. The owner allowed quietly fetching fresh information as long as it only reads. The content policy (`content_from` in `mod.rs`) already allows an inline script and `connect-src 'self'`, so no header changes.
- How it asks: every second, `fetch('/screen/board', {cache: 'no-store'})` with the last tag in `If-None-Match`. One second keeps a change in view within about 2 seconds. A `304` means nothing changed, and then nothing at all happens on the page. The script waits while the page is hidden and asks at once when it is shown again.
- Why not a socket or event stream: a plain read needs nothing kept open, works in whatever frame the chat gives the page, and is the same on loss of touch and its return.

## Structure

`view` is untouched: the board is still made from the harness's `/config` and `/travelers` each time it is asked for, and the rules stay there once.

1. **`pages`** (`pages.rs`):
   - `Page` draws the shell once: head (no refresh), `h1`, a quiet note element `#stale` (hidden, text "Not up to date"), then `<div id="board">` holding `Board`, then the script.
   - `Board` and its parts gain a `data-id` on each unit the script may replace on its own: each card (`card:<name>`), each column's list of cards (`cards:<station>`), each station's head, each station's steps `<details>` (`steps:<station>`), the rail, the bands, the hold panel. An id is the thing's own name, so it is the same on every draw.
   - `board()` is `GET /screen/board`: the same `Board` HTML alone (no html or head), with `ETag` (a hash of the HTML) and `Cache-Control: no-cache`. It answers `304` when `If-None-Match` equals the tag. With no folder open it answers the empty-screen words, the same way. `screen()` is the shell plus that same HTML, so the two never differ.
   - The script (a `const WATCH` string) does only this: fetch; on 200, parse the fragment and reconcile by `data-id`: a unit with the same id and the same HTML is left alone (not touched, not re-created); one that differs is replaced; a card or column list gains, loses or moves only the cards that were added, removed or moved. A station's `<details>` is replaced only if its steps changed, and then its `open` is carried over. The scroll position is never set (nothing is replaced wholesale, and the page is never navigated). On a failed fetch it shows `#stale` and touches nothing else; on the next good answer it hides `#stale` and reconciles to the line as it is now.
   - Still no button, input, form, link; the one script only calls `GET`.
2. **`mod`** (`mod.rs`): one more route, `.route("/screen/board", get(pages::board))`.
3. Everything else unchanged.

## Data

Nothing new is kept. No table, no migration. The tag is computed from the HTML on each ask and kept nowhere.

## Pages

- `GET /screen`: the page, drawn once; it is never asked for again by the page itself.
- `GET /screen/board`: the board's HTML for the script (read only, `ETag`, `304`).
- `ui://foreman/screen`: the same page as `/screen`.

## Stages to modules

| Stage | Where it happens |
|---|---|
| done-latest-three | `view::SHOWN_DONE` (3) and `view::order_cards` |
| crowded-compact | `view::Column.compact` set in `view::factory`; `pages` `CardView` (one line) and its styles; `order_cards` order unchanged |
| send-back-band-short | `pages` `Board` lane row height and `.back-word` style |

## Tests this changes

`interview-cd056da3` stage 1 says the latest five done works are shown and a count for the rest; it and any older test that counts five done cards or reads the full card (its kind) in a crowded column are the tester's to move to three and to the compact line. The words that stay are the station names, "done", "waiting on <name>" and the count of the rest.

## Findings

Not tried yet. To try by the builder: the owner's publish station with sixteen works waiting on one person, at 1024 and 1280 px, light and dark: do sixteen compact rows take about the room of five full cards, and is the hold in view; the send-back band at its shortest with two and three lanes.

| never-reloads | `pages::Page` without the meta refresh; the script asks, gets `304`, and does nothing; `data-id` units untouched when unchanged; opened `<details>` and scroll never touched |
| changes-in-place | `GET /screen/board` (`pages::board`) made by `view::factory` each time; the script's reconcile by `data-id` replaces only the card, column list, count, rail or hold that differs; one-second ask |
| out-of-touch | `#stale` shown on a failed ask, cards left as they were; hidden and reconciled on the next good answer; no reload |

## Tests this changes

Earlier journeys' tests that look for the meta refresh or for "no script" on the screen (360a9229 board-stays-current) are the tester's to move: the rule that stays is that nothing on the screen can change anything (no button, field, form or link, and the script only reads). The rule "the open station closes on refresh" (cd056da3) no longer holds and no test should depend on it.

## Findings

Not tried yet. To try by the builder: whether the chat's frame runs the page's script (if it does not, the page is as drawn and the `#stale` note cannot show); that a one-second `304` read is quiet on the owner's marketing factory (fifteen works at `measured`); light and dark; 1024 and 1280 px.

# Plan: interview-7f43417e, Foreman starts with one command on the owner's Mac

The app's rules and pages do not change. What changes is how the program starts (what it settles before it serves, and what it says), where it finds its harness, and one justfile recipe that makes a folder. Nothing new is kept in the database.

## Stack

As before: Rust, Dioxus fullstack, axum, SQLite. No new crate: the check for a running Foreman is a plain `std::net::TcpStream` GET of `/health`; the free port is a `std::net::TcpListener` bound to port 0 and let go. Tests: the same Playwright walks (`just walk-run`) and `cargo nextest run --features server --no-fail-fast`. The new stages run the built program as a person would (a process in a folder, its printed lines read, its addresses fetched), so they need the release folder from `just release` or the dx debug server; the tester picks.

## Structure

One new module, `server::launch`, the start of the program. It owns what a bare `foreman` settles. It may depend on `folder` (to ask whether a folder holds a factory) and on nothing else of the app; `mod` calls it, nothing calls `mod` back.

- `launch::settle() -> Start`: reads the arguments and the environment, in this order of say: a setting that is given (`DATABASE_URL`, `IP`, `PORT`, `DIOXUS_PUBLIC_PATH`, `HARNESS`) wins and is left as it is; otherwise Foreman's own choice. It sets `IP`, `PORT` and `DATABASE_URL` in the process environment before serving, because Dioxus reads `IP` and `PORT` itself (`dx_env::fullstack_address_or_localhost`) and `store`'s `connect` reads `DATABASE_URL`. It returns `Start { folder: Option<PathBuf>, addr, own_database: bool }`.
  - `IP`: not given, `127.0.0.1`. Never anything else unless given.
  - `PORT`: not given, 4747 if it can be bound on that IP, else a free port the system hands out. A `PORT` that is given is used as given, taken or not.
  - `DATABASE_URL`: not given, `sqlite:<home>/.foreman/foreman.db?mode=rwc`, the folder `.foreman` made if missing. `<home>` is `HOME`; no `HOME` is refused with words.
  - `DIOXUS_PUBLIC_PATH`: not set by `launch`. Dioxus already serves `<folder of the program>/public` when it is not set, which is where the release folder keeps the page files, from any working folder.
  - The folder to open: the one argument, `foreman <folder>`; else the working folder when `DATABASE_URL` was not given (the owner's own start); else none, and the last folder kept in the database is reopened as today (the walks). More than one argument is refused with a usage line.
- `launch::running(addr_file) -> Option<u16>` and `launch::note_port`: Foreman writes its port to `<home>/.foreman/foreman.port` when it chose its own database, after choosing the port. A start that finds that file and gets `200` from `/health` on that port says `Foreman is already running.`, prints the same two addresses, starts nothing and exits 0. A file whose port does not answer is stale and is overwritten. The file is removed on a told stop (`stop_with_signals`). A start while the first is still binding may start a second; accepted.
- `launch::say(...)`: prints, before serving and flushed, `Board: http://<ip>:<port>/screen` and `Claude Code: http://<ip>:<port>/mcp`; and, when the folder to open holds no factory (`folder::open` refuses), the line `No factory in this folder: tell Claude which folder to open.` In that case nothing is opened and the last folder kept is not reopened, so the board says that no folder is open; the program does not stop.
- `mod::run`: calls `launch::settle()` first, then serves as today; after migrating it opens `Start.folder` with `desk::open_folder` when it holds a factory, else `desk::reopen` only in the settings-given case above. A folder that will not start (the harness missing) is told on stderr and Foreman keeps serving.
- `plant::harness(dir)`: the order becomes `HARNESS`, else `harness` in the folder of the program, else `harness` on the `PATH`, else where `./up` looks (`../factory/target/release/harness`) as before. The refusal words name all of these.
- `justfile`: a recipe `release` (see below).

Dependencies point one way: `mod` -> `launch` -> `folder`; `desk`, `plant`, `pages`, `view`, `mcp`, `store` do not know `launch`.

## Data

Nothing new. The database is the same file layout in a new place (`~/.foreman/foreman.db`); `.foreman/foreman.port` is a one-line file, not a table.

## Pages

None new. The two addresses are `/screen` (the board) and `/mcp` (Claude Code), as the screen's own links already say. `/health` is what the second start asks.

## The release folder

`just release` (depends on `dx` and `harness`): `dx bundle --web --release`, then makes `dist/foreman/` holding `foreman` (the server program), `public/` (the page files) and `harness` (the factory's, from `target/harness/bin/harness`), and on macOS signs the program ad hoc (`codesign --force -s -`) as `walk-build` does. `dist/` is ignored by git. Nothing in it points at the checkout. It does not put `foreman` on the PATH or link it anywhere.

# interview-6aa71f6c: the names in a crowded station can be read

## Stack

Unchanged (Rust, Dioxus SSR, Playwright through `just walk-run`; no stage depends on the date). No new script: what the board shows is still drawn on the server and the existing read-only script only reconciles it by `data-id`. The board still has no button, field, form or link.

## Structure

The cause today: a one-line card is a flex row with the name (`min-width: 0`, ellipsis) and the state (`flex: none`) on the right. In a column of 1280 px / 8 stations the state words ("waiting on john") take nearly all of the line, so the name has room for one letter. The fix is to stop writing a shared state on every line, and to let the name have the line.

1. **`view`** (`view.rs`), where the rule lives once:
   - `Column` gains `shared: Option<Shared>`, where `Shared { words: String, count: usize, all: bool }`. It is set only in a compact column (`column.compact`), in `factory`, after `order_cards`: `words` is the commonest `Card.words` among the cards (a tie goes to the one that comes first, so the one waiting on a person wins), `count` is how many cards say it, and `all` is whether that is every card. Not compact: `None`.
   - A card has no flag of its own: a line says its state in words only when `card.words != shared.words`. This is one function, `says_state(column, card)`, used by `pages`.
2. **`pages`** (`pages.rs`):
   - Above a compact column's cards, one small line `.shared` with `data-id="shared:{i}"`: `all {words}` when `all`, else `{count} {words}`, for example "all waiting on john" or "9 waiting on john". It takes the colour of that state (person colour for waiting on a person), so the colour still says it. It has no control and no link.
   - The compact `CardView` becomes: the name first and taking the room (`flex: 1 1 auto; min-width: 0`), the state only when `says_state`, and nothing else. Only when the whole name does not fit does the name end with `text-overflow: ellipsis` (three dots). The state, when shown, is `flex: none`, small.
   - Every compact line gets `data-id="card:{name}"` (it has none today, and the reconcile needs it) and `title="{name}"`: hovering shows the full name. A `title` changes nothing, and is not a script. The full-size card is unchanged.
   - Person-waiting cards still come first (`order_cards`, unchanged) and keep the person colour (`.card.waiting`); the one-line row height is unchanged, so sixteen lines still take about the room of five full cards.
3. **`mod`**, `view` of everything else, the script (`watch.js`): unchanged. The new `.shared` line and the changed lines are plain HTML, so the existing reconcile replaces them when they differ.

## Data

Nothing new is kept. `Shared` is worked out from the cards each time the board is drawn.

## Pages

No new page. `GET /screen`, `GET /screen/board` and `ui://foreman/screen` draw the same board, so the two never differ.

## Stages to modules

| Stage | Where it happens |
|---|---|
| start-in-folder | `launch::settle` (working folder), `say`, `mod::run` opening it |
| start-in-other-folder | `launch::settle` (the argument), `mod::run` |
| no-factory-says-so | `launch::say` (the line), no reopen; the existing empty board |
| needs-no-settings | `launch::settle` (database, port 4747 or a free one), `plant::harness` (beside, then PATH), Dioxus's own public path beside the program |
| already-running | `launch::running`, `note_port`, `say` |
| settings-still-work | `launch::settle` leaves a given setting alone; `plant::harness` puts `HARNESS` first; the reopen of today kept when `DATABASE_URL` is given |
| this-machine-only | `launch::settle` defaults `IP` to `127.0.0.1` |
| release-folder | the `release` recipe in `justfile` |

## Tests this changes

None of the earlier tests should change: they start the server with `DATABASE_URL`, `IP`, `PORT`, `DIOXUS_PUBLIC_PATH` and `HARNESS` all given, which `settle` leaves alone.

## Findings

Tried. `dx bundle --web --release` leaves the program as `target/dx/foreman/release/web/server` and the page files in `.../public/`; `just release` copies them, with the harness, to `dist/foreman/` (`foreman`, `public/`, `harness`), signs both on macOS, and the copy runs from another place with no harness on the PATH and shows its board. Run under cargo (nextest), the dx debug program reads `CARGO_MANIFEST_DIR` and writes its stylesheet as a source path that answers 404; a person's shell has no such variable, and the release program does not read it. A second start finds the first by `~/.foreman/foreman.port` and `/health`. Not tried by hand: the board in Claude's chat after a real install.

| names-readable | `pages` compact `CardView` and its styles (name takes the room; ellipsis only when it does not fit) |
| state-shared | `view::Column.shared` set in `view::factory`; `view::says_state`; `pages` `.shared` line above a compact column |
| name-on-hover | `pages` compact `CardView` `title` of the whole name |

## Tests this changes

Earlier tests that read a compact line's state words on every line of a crowded station (5f53a4f7 crowded-compact and anything like it) are the tester's to move: the words that stay are the station names, the shared line ("all waiting on <name>" or "<n> waiting on <name>") and, on a line that differs from most, its own state. The state colour on every line stays.

## Findings

Not tried yet. To try by the builder: the owner's publish station with sixteen works waiting on one person at 1280 px with eight stations (and at 1024 px), light and dark: whether all sixteen names can be read and told apart with the state taken off, how long a name must be before it is cut, and that the hover title shows. And a mix (nine waiting on one person, seven working), to see that only the seven say "working".

# Plan: interview-dedd660c, a Claude Code plugin that gives Claude Code the Foreman tools

The app does not change: no Rust, no page, no table. This work adds files to the repo: a plugin, a marketplace file, a README. Nothing in `src/`, `Cargo.toml` or the `justfile` is touched.

## Stack

Claude Code's plugin format: a plugin is a folder with `.claude-plugin/plugin.json` and, for tools, a `.mcp.json` of servers; a marketplace is a `.claude-plugin/marketplace.json` at the root of a repo. The tests are Playwright specs that run through `just walk-run <spec>` as the other walks do, and read the files with Node (`fs`, `JSON.parse`); no stage here depends on the date or on the database. The one stage that needs Foreman running (`plugin-points-at-foreman`: that the address in the plugin answers as Claude Code's server) starts Foreman the way the other walks do and reads the address from the plugin file; no stage needs Claude Code itself.

## Structure

No module. Files only:

- `plugin/.claude-plugin/plugin.json`: `name` `foreman`, a `description` of one or two plain lines (what Foreman is: the screen and the tools that let Claude Code run an owner's factory; start it by typing `foreman` in a folder that holds a factory), a `version`.
- `plugin/.mcp.json`: one server, `foreman`, `type` `http`, `url` `http://127.0.0.1:4747/mcp`. No command, no `args`, no `env`: the plugin starts nothing. When nothing answers at that address Claude Code shows the server as not connected and has no Foreman tools; that is the whole of the no-Foreman case and the plugin does nothing about it.
- `plugin/` holds these two files and nothing else: no program, no factory, no hooks, no commands, no skills.
- `.claude-plugin/marketplace.json` at the repo root: `name` `foreman`, an `owner`, and `plugins` with exactly one entry: `name` `foreman`, `source` `./plugin`, the same description.
- `README.md` at the repo root (there is none today): a few lines. What Foreman is in one line. To start it: `foreman` in a folder that holds a factory. To add the plugin: `/plugin marketplace add Code-My-Spec/foreman`, then `/plugin install foreman@foreman`. One short line: the plugin looks at port 4747, so free that port if Foreman prints another address.

Dependencies: none. The plugin depends on the address `launch` already settles (port 4747, `/mcp`); the README is the only place that names the busy-port case.

## Data

Nothing is kept.

## Pages

None. `/mcp` already exists and is not changed.

## Stages

| Stage | Where it lives |
|---|---|
| plugin-points-at-foreman | `plugin/.claude-plugin/plugin.json` name `foreman`; `plugin/.mcp.json` one server at `http://127.0.0.1:4747/mcp` |
| plugin-holds-nothing-else | `plugin/` is those two files; `.mcp.json` has no command |
| plugin-says-what-foreman-is | `description` in `plugin.json` |
| no-foreman-no-tools | the server is a plain `http` address, no command; nothing starts it |
| repo-is-a-marketplace | `.claude-plugin/marketplace.json`, one plugin, `source` `./plugin` |
| readme-says-how | `README.md` |

## Findings

Not tried yet. To try by the builder: that `claude plugin validate` (or `/plugin validate`) accepts the plugin and the marketplace, and that `/plugin marketplace add` of this checkout and the install give Claude Code the Foreman tools with Foreman running, and none with it stopped.

## interview-2dc18c82: move the factory pin (issue 1c3f1c12)

One commit of the factory, `5f5197d5c09957e803d8a20e124c4d2f763e3893`, fixes a
step command keeping another's input open on a Mac. It changes only
`harness/src/main.rs`. Foreman moves to it; no Foreman code, page or data changes.

- **Pins**: two. `justfile`, recipe `harness` (`--rev`), and `Cargo.lock`, the
  `factory` package, moved with `cargo update -p factory --precise <hash>`.
  `Cargo.toml` names no revision and stays as it is. No other package in the lock
  moves.
- **Rebuilding the harness**: the recipe builds only when
  `target/harness/bin/harness` is missing, so remove `target/harness` and run
  `just harness`. The recipe itself is not changed ("No other change"), so any
  other checkout that already has the old program keeps it until it is removed
  the same way.
- **Structure, data, pages, stack**: unchanged.
- **Tests**: `just walk tests/interview-2dc18c82.spec`, with `HARNESS` as
  `walk-run` sets it (the rebuilt `target/harness/bin/harness`). The stage with
  held steps uses the steps program of a test folder, like the earlier journeys;
  the fault was intermittent, so one passing run does not alone prove the fix.
- **Issue**: resolve 1c3f1c12 after the lock, the justfile and the rebuilt
  harness are in place and the tests pass.

# Plan: interview-2800b1bd, the plugin helps a person set Foreman up

The app does not change: no Rust, no page, no table. One skill file is added to the plugin, the repo's marketplace file is deleted and the README's two add commands change.

## Stack

As interview-dedd660c: Claude Code's plugin format, where a skill is `skills/<name>/SKILL.md` with `name` and `description` in its frontmatter. The tests are Playwright specs that read the files with Node, run with `just walk-run <spec>`. No stage depends on the date or the database, and none needs Claude Code, brew or the network.

## Structure

No module. Files only:

- `plugin/skills/setup/SKILL.md`: the only skill. Frontmatter `name: setup` and a `description` saying it is for when there are no Foreman tools, or the person asks how to set Foreman up. Body, a few plain lines:
  - Foreman runs on this machine, a Mac with Apple silicon for now. On any other machine, say it does not run there yet and do not try to install it.
  - Install: `brew install code-my-spec/tap/foreman`.
  - Start: type `foreman` in a folder that holds a factory. It prints the board address and the address Claude Code uses.
  - The plugin looks at port 4747.
  - After it starts the Foreman tools appear; if they do not, reconnect the plugin's server with `/mcp`.
  - Claude may run the brew command and start `foreman` for the person, after asking them and never without asking. If the current folder holds no factory, ask which folder does and start it there.
- `plugin/` then holds exactly `.claude-plugin/plugin.json`, `.mcp.json` and `skills/setup/SKILL.md`. The first two are not changed.
- `.claude-plugin/marketplace.json`: deleted, and so is the then empty `.claude-plugin` folder at the repo root.
- `README.md`: the two commands become `/plugin marketplace add Code-My-Spec/plugins` and `/plugin install foreman@codemyspec`. Nothing else in it changes.

## Data

Nothing is kept.

## Pages

None.

## Stages

| Stage | Where it lives |
|---|---|
| plugin-has-setup-skill | `plugin/skills/setup/SKILL.md` frontmatter |
| setup-says-how-to-install | the skill body |
| setup-says-how-to-start | the skill body |
| setup-asks-before-running | the skill body |
| plugin-holds-pointer-and-setup | `plugin/` is the three files |
| repo-lists-no-marketplace | no `.claude-plugin/marketplace.json` |
| readme-adds-from-codemyspec | `README.md` |

## Tests this changes

Two tests of interview-dedd660c ask for what this request takes away, and are the tester's to change or retire: stage 2 (`plugin-holds-nothing-else`, which expects two files in `plugin/`) and stage 5 (`repo-is-a-marketplace`, which expects `.claude-plugin/marketplace.json`). Its other four stages still hold.

## Findings

On 2026-12-19 `Code-My-Spec/plugins` did not list `foreman` and `code-my-spec/homebrew-tap` had no foreman formula. The person chose to land with these commands; both are published separately, outside this work. Not tried yet: `claude plugin validate` on the plugin with its skill.

Built: the seven stage tests pass, and the five remaining interview-dedd660c tests pass. `claude plugin validate plugin` passes with a warning (no author) and lists the skill `foreman:setup`. Its plugin directory checks also say a submission to that directory would be refused for having no license; that is not part of this work. Not tried: installing the plugin and seeing Claude use the skill.
