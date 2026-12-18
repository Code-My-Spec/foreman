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

# From giving Claude one piece of work to that work done at the last station

**For:** a business owner who has Foreman in their Claude desktop app and a line they have said is right.
**Starts when:** the owner gives Claude one piece of work for their line.
**Ends when:** that work is at the last station, done, and the screen shows it.

## The walk

1. **The owner gives Claude a piece of work** → the work is on the screen at the first station of their line
2. **Claude does each step it is given** → the work moves station by station on the screen, each step showing who did it and how it ended
3. **Claude asks the owner at a step that is theirs** → the work waits there on the screen until the owner answers in chat, then moves on
4. **A step sends the work back** → the screen shows it back at the station the line says, and it goes forward again from there
5. **The work reaches the last station** → the screen shows it done

## Open

- Whether the screen can show the work moving without the owner reloading it: the builder, by trying it first.

## Later

- Installing Foreman in the desktop app.
- Work going on with the chat closed.
- Steps that are commands.
- Another program handing in work or being told when work moves.
- More than one piece of work at once.

## Already uses or asked for

- The line built in the first walk (setting up the line): its stations, who does each, what each step is told, send-backs, the hold.
- The existing factory library (github.com/Code-My-Spec/factory) moves the work and decides the next step. It is not changed. Foreman only hands it the line and records what each step ended with.
- The chat's Claude does the work of an agent's step, through MCP tools: it asks what the next step is, does it, and says how it ended. Foreman starts no agent of its own.
- The screen is for looking only: the state of the work is shown beside the line's config, and every change is made through an MCP tool.

## From the conversation

- "Basically the goal here should be that they build their own line and then it runs."
- "It should work like the factory and assign an agent, a human, or a script right?"
- Solved, once both walks exist: someone who has never seen it describes their work, and within about 30 minutes one real piece of work has gone through every station of their own line.

## Round 1 answers (interview-0614dff8)

- Is this what you want built? "Not quite. I want to be able to get the marketing factory into Foreman and see it in the UI and be able to run the workflow as it is with all the skills and customization. Open the folder and run it as is: the folder's step program still does each step, and the chat replaces ./desk." The changed request is `.code_my_spec/intake/running-one-piece-of-work.md`: the owner names a factory folder (factory.json plus its step program); Foreman shows it and runs it with the factory library as the folder's ./up does; the chat's Claude does no agent step itself, it only orders work and passes on the owner's answers. Foreman's own agents and commands are for later.
- How is a piece of work named on the screen? "You give it a short name when you hand it in, and the screen shows that name." The name is the work's key.
- Which line does the work go on? "The kind of work I name when I order it decides its route, as in the factory: post, refresh or video." An order with no kind or an unknown kind is refused, saying which kinds there are.
- A second piece of work while one is going? "Yes, many at once, as many as the factory's own workers allow. The screen shows all of them."
- When the work is done? "The finished work stays on the screen, done at the last station with every step it went through."
- A step ends in a way the line has no send-back for? "The work is shown stopped at the Hold, with the step and how it ended, until you tell Claude what to do."
- A person's answer at their step? "Yes: a short read-only line under the step with their answer, next to who did it and how it ended."
