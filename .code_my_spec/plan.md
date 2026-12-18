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

<<<<<<< HEAD
(To be written by the builder when the two things in "Tried first" are known.)

---

# Plan: interview-5e2bc4e1, a step is only its name, who does it and where it sends work back

This work removes; it adds one line on the screen. It is built on top of
interview-0614dff8 (open a factory folder and run it), so it starts once that
work has landed on `main`; the walk-2 modules named below (`folder`, `desk`,
`plant`) come from it. The stack, the one test command (`just walk-run`,
`just check`) and the page (`GET /screen`, no control of any kind) are as above
and unchanged. Three stages: plain-steps, line-kept, pass-shown. The earlier
journeys are landed and are not rebuilt; their stages about what a step is told
or given (`agent-tools`, the told lines of `describe-work` and `correct-line`
in interview-2dc572d1, and the kit parts of interview-0614dff8) are superseded
by plain-steps, and the tests that are only about them go.

## Structure

Foreman keeps the factory's shape of a step: its name, who does it (the
`actor` word, read as before: agent, script, or a person's name) and its `on`
send-backs. Nothing else about a step is known to Foreman.

- **`store`** (`src/server/store.rs`): drop `load_kit`, `save_kit` and the
  `step_kit` table. A new migration drops `step_kit`; the old migrations are
  not edited, and `factory`, `focus` and the folder row stay.
- **`book`** (`src/server/book.rs`): drop `set_told`, `set_kit`, the rule that
  a kit is set only on an agent's step, and the rule that removing or renaming
  a step takes its kit with it. Everything else is as it was.
- **`folder`** (`src/server/folder.rs`): stop reading `foreman-kit.json` and
  `plugin/prompts/<step>.md`. Opening still refuses a folder with no
  `factory.json` and rewrites nothing. A kit file or prompts folder that is
  there is not looked at.
- **`view`** (`src/server/view.rs`): drop the told and the skills, MCP servers
  and plugins from the step data. A step shows name, who does it, and its
  send-backs. A work's evidence gains the pass (below).
- **`pages`** (`src/server/pages.rs`): drop the told line and the Skills, MCP
  servers and Plugins lines. Still no button, input, form, link or script.
- **`mcp`** (`src/server/mcp.rs`): drop the `set_told` and `set_kit` tools
  from the list and from `LINE_TOOLS`; calling either is refused as no such
  tool. All other tools stay as they are.
- **`desk`** (`src/server/desk.rs`): `pass` records, as `retry` records its
  line, an evidence line on the work saying it was passed on from the hold to
  the station it went to, through the harness's `POST /travelers/<key>/evidence`.
  Nothing is written in the folder. A work that was never held gets none.

## Data

Only a removal: the `step_kit` table goes. Nothing is added; the pass line is
evidence the harness already keeps for the work.

## Pages

`GET /screen` only, as before, with fewer lines per step and one more line on
a passed work: "passed on from <hold> to <station>", shown as the retry line
is, under the steps the work went through.

## Stages to modules

| Stage | Where it happens |
|---|---|
| plain-steps | `folder`, `view`, `pages` stop at name, actor and send-backs; `mcp` has no `set_told`/`set_kit`; `store` drops `step_kit` |
| line-kept | no change to `book` lines, workers, routings, hold, or to `desk` ordering, answering, retry; the existing walk tests stay green |
| pass-shown | `desk::pass` records the line; `view` and `pages` show it with the retry line |

## Findings

None new. What walk 2 left open (the chat showing the page, the screen refresh,
the marketing factory run by hand) is still open.

## Demo slides

The demo slides are the ones each browser test leaves for its stage (the demo
step runs `just demo-walk`, which walks the tests with `SLIDES_DIR` set). The
slides that are only about what a step is told, or about the skills, MCP
servers and plugins an agent gets, go: the slide of the stage `agent-tools`
and the told and kit slides of the landed journeys, with the tests that leave
them (those tests are the tester's to remove; the builder does not touch
`browser/` or `tests/`). Every other slide stays: the line, the stations, the
workers, the workflows' steps with who does each, the send-backs, the kinds of
work with routes, the hold, and each work with its steps, who did each, how
each ended and its note. The slide of `pass-shown` is new, and shows a work
passed on from the hold with its line, as the retry slide does.
=======
Written by the builder after the six stage tests passed. What was tried, and
what was not:

- **Does the screen refresh by itself?** Not built. A `<meta http-equiv="refresh">`
  would reload the page under a reader and could not be tried in the
  Claude desktop app from here (no desktop app was available to the build). The
  page is as it is on the next look, which the `steps-done` stage allows.
  Still open: try the meta refresh inside the chat.
- **Does the chat show a Dioxus page** for a hand-set-up server and for a
  packaged extension (first walk's T017)? Not tried: it needs the Claude
  desktop app, which the build did not have. What is known: `GET /screen` and
  the resource `ui://foreman/screen` answer one self-contained page (styles
  inline, no script, no link, no control), which the browser tests read. Still open.
- **Where the marketing factory keeps its kit**: `plugin/prompts/<step>.md` holds
  what a step is told (`write.md`, `review.md`, `brief.md`, ...), and
  `plugin/agents/` the agents. It has no file saying a step's skills, MCP servers
  or plugins by workflow and step. `folder` therefore reads `foreman-kit.json`
  if a folder has one, else shows the first 400 characters of
  `plugin/prompts/<step>.md` as what the step is told, and no skills.
- **Running the marketing factory by hand**: not done. Its steps need Claude,
  accounts and a network (its README), and the build had none. The tests use a
  small folder of the same shape. Still to do by John.
- **`./desk pass`** is `POST /travelers` placing the held work at the station
  after the one it was held from; `pass` does the same.
>>>>>>> main
