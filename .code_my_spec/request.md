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

# Take out what a step is told and given (interview-5e2bc4e1)

Remove, do not add. This follows interview-0614dff8 (open a factory folder and run it), so build it on top of that work once it has landed.

Foreman should not know what a skill, a plugin, an MCP server or a prompt is. The factory library has the right shape: a step has a name, who does it and where it sends work back, and the folder's own step program decides everything else. Foreman keeps that shape. We just render it so we can see the line and see the progress as pieces of work move through it.

Take out:
- what a step is told, and an agent's skills, MCP servers and plugins: the step_kit table, the set_told and set_kit tools, and those lines on the screen;
- reading foreman-kit.json from a factory folder, and showing plugin/prompts/<step>.md as what a step is told;
- the stages, tests and demo slides that are only about those.

Keep everything else as it is: the screen showing lines, stations, workers, workflows' steps with who does each, send-backs, kinds of work with routes, the hold, and every piece of work with its steps, who did each, how each ended and its note.

One small fix while there: a work passed on from the hold shows no line saying so (in the demo, "lilac" reads done at the last station right after "push broken: the disk was full"). Show the pass, as a retry at the hold is already shown.

No questions are needed on this; if something is unclear, take the smaller reading.
