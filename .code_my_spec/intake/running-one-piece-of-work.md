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
