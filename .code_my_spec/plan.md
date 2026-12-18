# Plan: Foreman, from telling Claude how the work goes to a line they say is right

One journey, `interview-2dc572d1`, six stages: describe-work, agent-tools,
correct-line, send-back, many-lines, full-factory.

## Stack

- **Language and app**: Rust, one Cargo workspace at the repo root, one crate
  `foreman`. Rust because the factory library is Rust and the owner asked for
  Dioxus. Same lint settings as the factory (`unsafe_code = forbid`, clippy
  pedantic).
- **The factory library**: `factory = { git = "https://github.com/Code-My-Spec/factory", features = ["json"] }`.
  It is used as it is and is not changed ("Factory should remain pure").
  A line is exactly its model: `Config { lines, workers, workflows, routings, hold }`,
  `Line { name, stations }`, `Station { name, worker, buffer, manual }`,
  `Worker { name, person }`, `Workflow { name, steps }`,
  `Step { name, actor, on, limit, timeout, retries, model }`,
  `Routing { kind, version, operations }`, `Operation { at, run, demands, produces, on }`,
  `Hold { worker, run }`.
- **Kept**: SQLite on the owner's machine (`rusqlite`, bundled), in a file the
  owner's machine keeps (`foreman.db`, path from `--db`).
- **The screen**: one Dioxus component tree rendered on the server to a single
  HTML page (`dioxus-ssr`) with its styles inline and nothing loaded from
  outside, no script, no link, no form, no button. It is served at
  `GET /screen` and is also the page the MCP server hands the chat as its
  screen resource (`ui://foreman/screen`).
- **How Claude changes things**: an MCP server (streamable HTTP, JSON-RPC at
  `POST /mcp`) with the tools below. Every change is made through a tool; the
  screen has no way to change anything.
- **Browser test tool**: Playwright (Node, `tests/browser/`). Each test says
  what the owner says to Claude by calling the MCP tools over HTTP, then opens
  `/screen` in a browser and checks the words on the page.
- **The one command**: `just test-browser`. It builds `foreman`, starts it on a
  free port with a fresh empty SQLite file in a temp directory, runs every
  Playwright test against it, and stops it. No stage depends on today's date.
- **Other recipes**: `just copy-setup` stays as it is for now (nothing to set
  up until the code lands; it will grow `cargo fetch` and `npm ci` for the
  browser tests). `just check` runs `cargo fmt --check`, `cargo clippy`, `cargo test`,
  then `just test-browser`.
- **Tried first, by the builder** (the two open points; neither changes what
  the tests check):
  1. whether the chat shows the `ui://foreman/screen` page for a hand-set-up
     local server. The page is one self-contained HTML document, which is what
     such a screen needs. If the chat will not show a Dioxus page, the page
     stays the same and only how it is handed over changes.
  2. whether a packaged desktop extension shows the same screen. Findings are
     written at the end of this file when known.
- **Left for later** (the request's Later list): running one piece of work,
  installing Foreman in the app, work going on with the chat closed, steps that
  are commands, other programs handing in work. REST, websocket and hooks
  around the factory are not built here: no stage needs them.

## What Foreman adds beside the factory

The factory's model has no place for what a step is told, or for the skills,
MCP servers and plugins an agent gets, and it is not changed. Foreman keeps
those itself, beside the factory's config, per workflow step (`step_kit`).
The factory's `Step.actor` is a free word the engine does not read. Foreman
reads it this way, everywhere:

- `agent` is an agent;
- `script` is a script;
- anything else is a human, and the word is the human's name (`john`);
  `human` alone is a human with no name given.

Who does a station is shown as the station's worker (a `Worker` with `person`
true is a human) and, for what runs there, the kind of each step's actor.

## Structure

Dependencies point one way: `pages` and `mcp` call `book`, `book` calls
`store`, and nothing calls upward. Pages never touch the database.

1. **`store`** (`src/store.rs`): owns the SQLite file and nothing else.
   Functions: `open(path)`, `load_config() -> Config`, `save_config(&Config)`,
   `load_kit() -> Vec<StepKit>`, `save_kit(&[StepKit])`, `load_focus() -> Option<String>`,
   `save_focus(Option<&str>)`. Depends on nothing but `factory` types.
2. **`book`** (`src/book.rs`): the line book. Owns every rule about the line
   and its kit, once. Functions the rest may call: `add_line`, `remove_line`,
   `add_worker`, `add_station`, `remove_station`, `move_station`,
   `set_station_worker`, `add_workflow`, `add_step`, `remove_step`,
   `add_routing`, `set_send_back` (an operation's `on`) and `set_step_send_back`
   (a step's `on`), `set_hold`, `set_told`, `set_kit`, `focus_line`, `view()`.
   Rules it keeps:
   - an edit that makes `Config::validate` fail is refused with the factory's
     own message, and nothing is changed or saved;
   - the actor of a step is read as above; skills, MCP servers and plugins can
     be set only on a step whose actor is `agent`, and are refused on a human's
     or a script's step (so those stations show none of them);
   - removing or renaming a step, workflow or station takes its kit with it;
   - `focus_line` is refused for a line that does not exist;
   - a line added becomes the focus (the line being talked about), unless the
     owner asks for another.
   Depends on `store`.
3. **`view`** (`src/view.rs`): turns the book into the plain data the screen
   shows (`Screen`): `lines: Vec<String>` (all names), `focus: Option<LineView>`,
   `hold: Option<HoldView>`. A `LineView` is the line's name and its stations
   in order; a `StationView` is the name, the worker (name and kind), the
   steps run there for each kind of work (name, actor kind and name, told,
   and for an agent its skills, MCP servers and plugins), and its
   send-backs (outcome and the station or step it goes to). A send-back is
   listed only where the owner said one exists. No "agreed" mark exists
   anywhere. Depends on `book`'s read side.
4. **`pages`** (`src/pages.rs`): the Dioxus components that draw a `Screen`
   and `render() -> String` for the self-contained page. Reads only `Screen`.
   Draws no `button`, `input`, `form`, `a` or `script`.
5. **`mcp`** (`src/mcp.rs`): the MCP server: lists the tools, runs a tool by
   calling `book`, answers with a short sentence of what changed (or the
   refusal's words), and serves the `ui://foreman/screen` resource from
   `pages`. Depends on `book`, `view`, `pages`.
6. **`main`** (`src/main.rs`): reads `--db` and `--port`, opens the store,
   serves `GET /screen` and `POST /mcp`. Nothing else.

### The MCP tools (names are the owner's words, in the factory's own terms)

`add_line`, `remove_line`, `add_worker` (name, person), `add_station` (line,
name, worker, optional position), `remove_station`, `move_station`,
`set_station_worker`, `add_workflow`, `add_step` (workflow, name, actor,
position), `remove_step`, `add_routing` (kind, version, operations),
`set_send_back` (kind, version, station, outcome, goes to), `set_step_send_back`,
`set_hold` (worker, run), `set_told` (workflow, step, text),
`set_kit` (workflow, step, skills, mcp_servers, plugins), `show_line` (name),
`show_factory` (what is there now, as words, for Claude to read back).
A tool that is refused returns the reason as an error and changes nothing.

## Data

In `foreman.db`:

- `factory(id = 1, config)`: the factory's `Config` in its own JSON form
  (the `json` feature). One row. Everything the factory model holds (lines,
  stations, workers, workflows, steps, routings, hold) is kept this way and
  nowhere else.
- `step_kit(workflow, step, told, skills, mcp_servers, plugins)`, primary key
  `(workflow, step)`. `told` is text and may be set on any step. `skills`,
  `mcp_servers` and `plugins` are lists of names, empty unless the step's
  actor is `agent`.
- `focus(id = 1, line)`: the name of the line being talked about.

A fresh database holds an empty `Config`, no kit and no focus; the screen then
says "No line yet. Tell Claude how your work goes."

## Pages

- `GET /screen`: the screen, the only page. It shows the focus line's name,
  then each station in order as a card: its name; "who does it" (the worker's
  name and "human", "agent" or "script", with the name of a human beside it);
  for each step run there, its name, who does it and, in a short read-only
  line under it, what it is told; for an agent step, "Skills", "MCP servers"
  and "Plugins" with the names (none shown for a human's or a script's step);
  each send-back as "Sent back to <station> on <outcome>" (and for steps
  "<step> goes back to <step> on <outcome>"). Below the line, "Other lines"
  lists the other lines by name, and "Hold" shows who works the hold and by
  which workflow. It has no controls and no mark that the line is right.
  Stages here: all six.
- `POST /mcp`: not a page; where Claude's tools are called. Stages: every
  stage uses it to say what the owner says.
- `ui://foreman/screen`: the same page, handed to the chat as its screen.

## Stages to modules

| Stage | Where it happens |
|---|---|
| describe-work | `add_line`, `add_worker`, `add_station`, `add_workflow`, `add_step`, `add_routing`, `set_told`; shown on `/screen` |
| agent-tools | `set_kit` (refused for a human's or a script's step); shown on `/screen` |
| correct-line | `move_station`, `remove_station`, `set_station_worker`, `remove_step`, `set_told`, `set_kit`; `/screen` shows the line as changed, with no mark and no control |
| send-back | `set_send_back`, `set_step_send_back`; shown on the station |
| many-lines | `add_line` again, `show_line`; `/screen` shows the focus line and lists the others |
| full-factory | the marketing factory's own shape (three lines, six workers, workflows with steps that send back, three routings, a hold) said through the same tools, and shown |

## Findings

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
