# Rust and Dioxus on the 4.x line

Written 2026-12-18. Parked: come back to it.

## Where Foreman is

- Work `interview-2dc572d1` (the first walk, setting up the line) is parked on
  hold since 2026-12-17 23:03.
- Done on its branch `interview/interview-2dc572d1`: the request, the plan, six
  stage tests in `browser/tests/interview-2dc572d1.spec.ts`, and Rust wrappers
  in `tests/journeys/interview_2dc572d1.rs`.
- All six fail only because the app has no `/screen` page yet.
- Copy: `/Volumes/X10 Pro/github/foreman-interview-2dc572d1`.

## Why it stopped

Brew `codemyspec` 4.0.1 only knows Phoenix and Ash.

- `factory/package/workflow` (function `settings`) starts each plant's
  `cms-step` with `--kit kit/codemyspec`, plus `kit/ash` when `mix.exs` has Ash.
- It never passes `--tests` or `--journeys`, so `cms-step` uses its defaults,
  `test` and `test/journeys` (`factory/src/bin/cms-step.rs`, lines 79 and 83).
- Foreman's tests are in `tests/journeys` and `browser/tests`. The tests step
  said "No test names stage 1,2,3,4,5,6" each round, and put back the tester's
  browser tests as outside its folder.

No Dioxus run has been through the 4.x factory. The one Dioxus run on our line
(auction drill, 2026-12-08, project 51833cc5) was on the old Elixir loop.

## The change

In the CodeMySpec repo, factory package. Three parts:

1. **A Rust kit.** A folder `factory/scaffold-kit/rust`, laid over the app's
   root like the other two, linked to the skills in `plugins/rust` and
   `plugins/dioxus`. Add it to the `cp -RL` line in `factory/package/build`.
2. **Pick it by repo.** In `settings` in `factory/package/workflow`: when
   `$repo/$project/Cargo.toml` exists, use the Rust kit and add
   `--tests tests,browser/tests --journeys tests/journeys,browser/tests`.
3. **PATH.** `~/.cargo/bin` on the plant's PATH.

Then run hot from source and restart the `codemyspec` service. A restart stops
any running step: check none is running first.

## Not checked

- Whether the `plugins/rust` and `plugins/dioxus` skills fit the kit's shape.
- The run, certify and demo steps on a Rust repo. Expect more stops, each found
  at its step.
- Foreman's project type on the server is `rust`.
- The trimmed scaffold (no sign-in, SQLite) has never been built on.

## What the old-loop Dioxus run needed (from Evals' record)

Five operator fixes, none for the building:

- project typed Phoenix, set to Rust
- loop PATH had no `~/.cargo/bin`
- no Rust CI file in the repo (Foreman has one, green)
- walk recipe inherited cargo's variables
- scaffold fault on `GET /_dioxus` (commit 04b404c in `drill-auction-dioxus`)

Record: `codemyspec-evals/runs/2026-12-08-auction-build-codemyspec-loop-dioxus/results.md`.

## Decided for the walk (round 1 answers)

- Stations are done by an agent, a human or a script, as in the factory.
- An agent's station says which skills, MCP servers and plugins it gets.
- Test of "full enough": the marketing factory can be described and shown.
- The current line is shown, others listed by name.
- No "Agreed" mark.
- Not put to John, default taken: the factory's words (line, station, who does
  it); what a station is told shown under it; a send-back shown only where the
  owner says one exists.

## Still to do after this

- The second walk, running one piece of work, is not sent.
- Leftover from a misfiled send: parked work `interview-7fcc37c6` on the
  CodeMySpec project, its branch and copy `cms-carve-interview-7fcc37c6`.
