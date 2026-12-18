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
