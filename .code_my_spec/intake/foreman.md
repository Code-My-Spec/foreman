# Brief: someone new can't set up a factory without us

**Who:** John, for a business owner who only ever talks to Claude in chat.
**Date:** Dec 17, 2026

## What they asked for
A Dioxus app, launched as a Claude MCP app, with a simple screen showing line configs and maybe workflows, kept in SQLite. This names a fix.

## The problem
An owner cannot make a line for their own work. Today a line exists only because John asks an agent to write a config file and a step program in a repo. (assumed: no one outside us has done it)

## The steps today

| # | Who | What | Waits for |
|---|-----|------|-----------|
| 1 | John | says how the work should go | |
| 2 | Agent | writes the config and what each step does | John |
| 3 | John | starts it and hands in a piece of work | |
| 4 | John | asks the agent what is on the line | the agent reading the record |

Starts with: a kind of work someone does repeatedly. Ends with: one piece of that work finished by the line.

## How big it is
Not sized. John: "for the hell of it". Also a real project to run through our own skills and build. (assumed)

## Solved means
- [ ] Someone who has never seen Factory describes their work, and within about 30 minutes one real piece of work has gone through every station of their own line.
- [ ] They can see how the line is set up and what is on it, without asking.

Must not change: the line's setup is the exact model Factory has today.

## The steps as they should be

Starts with: the owner saying how their work goes.
Ends with: one piece of their work at the last station.

| # | Who | Does | Gets | Done when | If it is not right |
|---|-----|------|------|-----------|--------------------|
| 1 | Owner | describes their work in chat | a line: stations, who does each, what each step is told | they read it on screen and say "that is how my work goes" | they say what is wrong and it is changed |
| 2 | Owner | asks for a change in chat | the line changed | the screen shows the change | same |
| 3 | Owner | hands in one piece of work | the work on the line | it shows at its first station | |
| 4 | The line | does each step | the work moved on, or sent back with a reason | it shows at the last station | back to the step named, with the reason |
| 5 | Owner | looks | what is where, and what waits on them | nothing needs asking | |

The screen is for looking only. All changes are said in chat.

What changes from today: no repo, no config file written by hand, no step program.
Most likely way this still goes wrong: the line is drawn but nothing can run it.

## Decided
- Foreman runs on the owner's machine, inside the Claude desktop app. Their lines and work are kept on their machine.
- The Claude in the chat does the work: it asks Foreman for its next step, does it in the chat, and says done with pass or fail. A step that is the owner's is Claude asking them.
- Not in the first version: work going on with the chat closed, more than one step at a time, steps that are commands.

## Open questions
- Whether a Dioxus page can be shown as the screen inside the chat (it must be one page that loads nothing from outside): builder, by trying it first

## Other problems that came up
- Metric Flow's check leaves its reports where the line does not read them: separate, an existing project's fault.

## Things they already use or want
Dioxus. A Claude MCP app. SQLite on the person's machine. A view-only screen. Changes by MCP tool. Name: Foreman.
