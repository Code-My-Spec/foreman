# From opening a factory folder to its work running, answered from chat

**For:** someone who has a factory in a folder (a `factory.json` and the program its steps run) and Foreman in their Claude desktop app. The first one is John's marketing factory.
**Starts when:** the owner tells Claude which folder their factory is in.
**Ends when:** a piece of work they ordered in chat has gone through every station of that factory, with their own steps answered in chat, and the screen showed it the whole way.

## The walk

1. **The owner tells Claude the folder** → the screen shows that factory as it is: every line and its stations, the workers, each workflow's steps with who does each and where each send-back goes, each kind of work with its route, and the hold
2. **The owner orders a piece of work in chat** (a kind, a name, what it is about) → the work is on the screen at the first station of its kind's route, and the factory starts on it
3. **The factory does its own steps** → the screen shows the work move, each step with how it ended and its note; the folder's own step program does each step, as it does today
4. **A step is the owner's** → the screen shows the work waiting on them; Claude tells them what it wants and they answer in chat (their answers, yes, or no with a reason); the work moves on, or back where the line says
5. **The work stops at the hold** → the screen shows why; the owner tells Claude to send it back where it was or pass it on
6. **The work reaches the last station** → the screen shows it done

## Open

- Whether the screen can show work moving without the owner reloading it: the builder, by trying it first.

## Later

- Installing Foreman in the desktop app.
- Foreman doing a step itself (starting an agent with skills, or running a command) for a line made in chat with no step program.
- Changing an opened factory's line from chat.

## Already uses or asked for

- The existing factory library (github.com/Code-My-Spec/factory) serves the folder's `factory.json` and gives out its steps, exactly as the folder's own `./up` does today (`harness serve` and `harness work`, with the folder's `hooks.perform` program doing each step). It is not changed, and nothing in the factory folder is rewritten.
- The chat takes the place of the folder's `./desk`: what is waiting on the owner, ordering work, showing what happened to an order, answering, yes and no, retry and pass at the hold. Each is an MCP tool that records evidence on the work, as `./desk` does.
- Many pieces of work at once, as many as the factory's own workers allow.
- A step's skills, plugins, MCP servers and what it is told show on the screen where the folder says them (the first walk's kit, read from a file in the folder). The step program still decides what runs.
- The screen is for looking only.
- The proof is the marketing factory at `../marketing-factory`: three lines (plan, make, ship), eight stations, three kinds of work (post, refresh, video), steps done by agents, scripts and John.

## From the conversation

- "I want to be able to get the marketing factory into Foreman and like see it in the UI and be able to run the workflow as it is with all the skills and customization."
- "Keep refining the specification and the journeys and improving them until we can run the full marketing factory in there, that's my goal."
- Asked which way Foreman runs a line, John chose: open the folder and run it as is; the folder's step program still does each step; the chat replaces `./desk`.
