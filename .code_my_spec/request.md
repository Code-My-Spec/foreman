# From telling Claude how the work goes to a line they say is right

**For:** a business owner who has Foreman in their Claude desktop app and work they do over and over. Today they cannot set up a line without us.
**Starts when:** the owner tells Claude how one kind of their work goes.
**Ends when:** the line on the screen is one they say is right.

## The walk

1. **The owner tells Claude how their work goes** → their stations are on the screen, in their order, each with who does it
2. **The owner says what is wrong with it** → the screen shows the line as they now say it

## Open

- Whether a Dioxus page can be shown as the screen inside the chat (it must be one page that loads nothing from outside): the builder, by trying it first.
- Whether a packaged desktop extension shows its screen in the chat the way a hand-set-up local server does: the builder, by trying it first.

## Later

- Running one piece of work: the owner gives Claude a piece of work; Claude does each step it is given and asks the owner at a step that is theirs; it ends with the work at the last station, done.
- Installing Foreman in the desktop app.
- Work going on with the chat closed.
- Steps that are commands.
- Another program handing in work or being told when work moves.

## Already uses or asked for

- A general-purpose application around the existing factory library (github.com/Code-My-Spec/factory), which is not changed.
- A line is the exact model the factory library has today: lines, stations, workers, workflows, routings.
- REST, MCP, a websocket and hooks around it; a Dioxus front end; SQLite on the owner's machine.
- It runs on the owner's machine, in the Claude desktop app. The screen is for looking only: every change is said in chat and made through an MCP tool.

## From the conversation

- Nobody has done this yet. Today John asks an agent to write a config file and a step program in a repo that wraps the factory; the marketing factory and CodeMySpec's own line were both made that way.
- "They should talk about it and then it should be reflected in the UI but UI should be view only at this point."
- "Factory should remain pure."
- Solved, once both walks exist: someone who has never seen it describes their work, and within about 30 minutes one real piece of work has gone through every station of their own line.

## Answers to the first round of questions

- Is this what you want built? "Yes we also need to be able to specify what skills/mcp servers/plugins an agent gets, so include some of that. Like, we should be able to (for example) render the marketing factory once this passes." So for a station an agent does, the owner can say which skills, MCP servers and plugins that agent gets, and the screen shows them. A line as full as the marketing factory (several lines, workers, workflows, routings, a hold) can be described and shown.
- What do you call the things on the line? He does not mind: use the factory's own words, line, station, and who does it. The model is "the exact same model we have" in the factory library.
- Who can do a station? "It should work like the factory and assign an agent, a human, or a script right?" Three kinds, as in the factory: an agent, a human, or a script. A name can sit beside the kind.
- What should the screen show for each station? He does not mind: the name and who does it, with what it is told as a short read-only line under it. For an agent's station also the skills, MCP servers and plugins it gets.
- Can work go back to an earlier station? He does not mind: show a send-back only where the owner says one exists, as the factory's routings allow.
- What if you have more than one kind of work? Show the line we are talking about, with the others listed by name.
- How does the line show that you said it is right? "No mark, just show the line"

---

# Take out the line-building tools and Foreman's own lines (interview-d7e76682)

An addition to interview-5e2bc4e1 (the removal), decided by the owner: make it part of that same work if it is not built yet, else a work right after it.

Remove the line-building tools and Foreman's own database of lines as well: add_line, remove_line, add_worker, add_station, remove_station, move_station, set_station_worker, add_workflow, add_step, remove_step, add_routing, set_send_back, set_step_send_back, set_hold, and the tables, stages, tests and slides that are only about a line made in chat. Such a line has no step program and can never run.

Foreman is then two things only: a screen that shows an opened factory folder's line and its work moving, and the chat in place of the folder's ./desk (open a folder, order work, what is waiting, answer, yes, no, retry, pass). A line is changed by editing the folder's factory.json, as today. The first walk's journey (interview-2dc572d1) no longer applies: delete it and its tests, do not rewrite them.

No questions are needed; take the smaller reading.

## interview-2ad0650a

Two things found opening the real marketing factory by hand.

1. A factory that is already running. The marketing factory is kept running by its own ./up, on plant.db in its folder. Today open_folder deletes the folder's plant.db.port and starts a second harness serve and a second set of workers on the same plant.db. That breaks the running factory and its ./desk, and two sets of workers would do the same work twice. Wanted: when the folder's plant.db.port names a port that answers, Foreman shows and answers that factory and starts nothing. It never deletes the port file of a factory that answers. Stopping Foreman leaves a factory it did not start running. Only when nothing answers does Foreman start one, as now.

2. Factories left running. When Foreman is stopped, the harness serve and harness work it started keep running. 324 of them are left on this machine from tests and walks (just walk-run kills only the app). Wanted: a factory Foreman started stops when Foreman stops, however Foreman is stopped, and a test or walk leaves no harness program behind.

Nothing else changes. No new screen parts.

### Answers, round 1

- Is this what you want built? Yes, that is right.
- When Foreman opens a running factory, should Claude say so in its reply? Yes, say it is using the factory already running.
- If you open a different folder, should the factory Foreman started for the first one stop? Yes, stop it.
