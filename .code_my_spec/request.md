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

## interview-360a9229

The screen is a text list and it looks bad. I want a board I can read at a glance, for whatever factory folder is open.

Across the top, the lines as one rail running left to right: a dot for each station, with the line's name over its group of stations. Under each station, a column. Each work on the line is a card in the column of the station it is at. A card shows the work's name, its kind, and its state in a colour and a word: working, waiting on a person (with who, and this one should stand out most), done. Each station shows who does it. The steps inside a station are there but lighter than the cards. Where work can be sent back, show it on the rail without the marks piling on top of each other. The hold sits apart from the line, with the works stopped in it and why, and it must fit the window without scrolling sideways on a laptop. Many works at one station must stack and still be readable (my real factory has eight waiting at one station). The board keeps itself current so I see work move without reloading. Light and dark. Few words. Still view only.

Two mocks to take from, the rail from the first and the cards from the second:
/private/tmp/claude-501/s/269498340212/scratchpad/design/mock.html
/private/tmp/claude-501/s/269498340212/scratchpad/design-kanban/mock.html

### Answers, round 1

- Is this what you want built? Yes, that is right.
- How soon should you see work move, without reloading? Within a few seconds.
- Done works pile up in the last column. Show them all, or the latest few and a count? The latest few, and a count of the rest.
- In a column, which card comes first? Waiting on a person first, then the oldest first.
- Light or dark: should the board follow your computer's setting? Yes, follow my computer's setting.

## interview-cd056da3

I opened my real marketing factory on the new board. Two things are wrong.

1. Fifteen works that have finished sit at the last station, measured, and every card says QUEUED. They are done: each arrived at measured, and measured has nothing to run and nobody does it. A work that has arrived at a station with nothing to run should say done, and the latest-few-and-a-count rule for done works should apply to them.

2. The list of steps under each station pushes the cards far down the page. My edit station has ten steps, so the first card in every column starts below all ten. I open the board to see the work. Cards should start right under the station's name and who does it, level across all columns, and the steps should take no room unless I want them (they can sit below the cards or fold away, whichever is simpler).

### Answers, round 1 (interview-cd056da3)

- Is this what you want built? Yes, that is right.
- Where should the steps go? Folded away, shown only if you ask. I looked at the board and asked what the list of words was, so they should not show until I open a station.
- Should a station with nothing to run always count its works as done? Yes, only at a station with nothing to run.

## interview-5f53a4f7

Three small things on the board, from looking at my real factory on it.

1. Finished work: show only the latest three, then the count of the rest. Five is more than I need.

2. A station with many works waiting (my publish station has sixteen) runs off the bottom of the window and pushes the hold out of sight. When a column has more than a few cards, make the cards compact, one line each with the name and the state colour, so sixteen fit in about the room five take now. Waiting-on-a-person cards are never hidden behind a count.

3. The send-back marks take a tall band between the rail and the station names. Make that band as short as it can be and still be readable.

Also: when I open a station's steps, they must stay open when the board refreshes itself.

### Answers, round 1 (interview-5f53a4f7)

- Is this what you want built? Yes, that is right, except drop the line about a station staying open when the board refreshes: my other request stops the page reloading at all.
- How many cards in a column before they turn compact? More than five.
- In a crowded column, should a card waiting on a person stay full size? One line like the rest, but first and in the person colour. My sixteen at publish are all waiting on me, so full size would fix nothing.

## interview-ae1e1f73

The board reloads the whole page every four seconds. That should not be. The page must never reload itself. When something on the line changes, a work moves, starts waiting, finishes, goes to the hold, only that part of the board changes, in place, without a flicker, and my scroll position and anything I opened stay as they were. When nothing changes, nothing on the page happens. I should still see a change within a few seconds of it happening.

This replaces the "steps stay open when the board refreshes" part of my last request: with no reload there is nothing to survive.

### Answers, round 1 (interview-ae1e1f73)

- Is this what you want built? Yes, that is right.
- How soon after something changes should you see it? Within about 2 seconds.
- If the board loses touch with Foreman, what should you see? A small quiet note that the board is not up to date, gone when it reconnects.
- May the board quietly fetch fresh information by itself? Yes, as long as it only reads.

## interview-7f43417e

I want to install Foreman on my Mac and start it with one command. Today it only runs from a debug build, with four settings typed by hand (where the harness is, where its database is, the port, where its page files are).

What I want: after install, I type `foreman` in a folder that holds a factory, and it starts on this machine only (127.0.0.1), opens that folder, and prints the address of the board and the address Claude Code connects to. `foreman <folder>` does the same for another folder. With no factory in the folder it still starts and says so.

It needs no settings: it uses the harness installed beside it (or the one on the PATH), keeps its own database in a folder of its own under my home folder, picks a free port if its usual one is taken, and finds its page files where it was installed. The settings that exist today keep working for the tests.

There is one command in the justfile that makes the release build as one folder I can copy somewhere else and run from there: the program and its page files, nothing needed from the checkout.

It must never listen on anything but this machine unless I set that myself.

### Answers, round 1 (interview-7f43417e)

- Is this what you want built? Yes, that is right.
- What is its usual port? 4747.
- Where does it keep its own database? A hidden folder .foreman in my home folder.
- If you type foreman while it is already running, what should happen? Say that Foreman is already running and print its two addresses, without starting another.
- What should it say when the folder holds no factory? The recommended line is fine: "No factory in this folder: tell Claude which folder to open."
- Does this work also put the foreman command on your PATH? No, the folder only. Brew will put it on the PATH later.

## interview-6aa71f6c

On the board, when a station is crowded and its cards become one line each, the name of the work is cut to its first letter. With eight stations on a 1280 wide screen, the sixteen works waiting at one station read "o", "b", "b", "s"... beside "WAITING ON JOHN", so I cannot tell which work is which. I want to be able to read the name of each work in a crowded station. The state can give up room for it: when every one-line card in a station says the same thing, I do not need it repeated in full on every line. Hovering a line should show the full name.

### Answers, round 1 (interview-6aa71f6c)

- Is this what you want built? Yes, that is right.
- Where should the shared state be written once? Once, in a small line at the top of the station, such as all waiting on John.
- When the lines in a station are not all the same, what should each line show? Each line keeps its colour; only the lines that differ from most say their state in words.
- What if a name is longer than the line? Cut it with three dots at the end only when it really does not fit; hovering shows all of it.

## interview-dedd660c

Add a Claude Code plugin to this repo, in a folder named plugin. Installing it gives Claude Code the Foreman tools: it points Claude Code at the Foreman running on this machine, at http://127.0.0.1:4747/mcp. It holds nothing else: no copy of Foreman, no factory. Its description says in one or two plain lines what Foreman is and that you start it by typing foreman in a folder that holds a factory. When Foreman is not running, Claude Code simply has no Foreman tools; that is fine. Also make the repo itself a plugin marketplace that lists this one plugin, so one command adds it. Say in the README, in a few lines, how to start Foreman and how to add the plugin.

### Answers, round 1 (interview-dedd660c)

- Is this what you want built? Yes, that is right.
- What should the plugin and the marketplace be called when you see them in Claude Code? Both are called foreman.
- Foreman takes another port when its usual one, 4747, is busy. What should the README say about that? One short line: the plugin looks at port 4747, so free that port if Foreman prints another address.

## interview-2dc18c82

The harness bug in issue 1c3f1c12 is fixed in the factory repo at revision 5f5197d53 (full hash: run git ls-remote https://github.com/Code-My-Spec/factory main). On a Mac a step command started at the same moment as another could keep its input open, so a step stayed working until an unrelated one ended. Move Foreman to that factory revision everywhere it is pinned (the justfile harness install and Cargo.lock), rebuild the harness, and resolve issue 1c3f1c12. No other change. No interview is needed: this is a one-line pin move.

Note: `git ls-remote` gives `5f5197d5c09957e803d8a20e124c4d2f763e3893`, one commit past the old pin and the fix itself; `5f5197d53` above differs in its last character.

## interview-2800b1bd

Add one skill named setup to the Claude Code plugin in the plugin folder. It is for the person who added the plugin but has no Foreman tools, or who asks how to set Foreman up. It tells Claude, in a few plain lines: Foreman runs on this machine (a Mac with Apple silicon for now); install it with `brew install code-my-spec/tap/foreman`; start it by typing `foreman` in a folder that holds a factory, which prints the board address and the address Claude Code uses; the plugin looks at port 4747; after starting it, the Foreman tools appear (reconnect the plugin's server with /mcp if they do not). Claude may run the brew command and start foreman for the person after asking them. Nothing else changes. Also take out the marketplace listing in this repo (.claude-plugin/marketplace.json) and its README lines: the plugin is listed in the CodeMySpec marketplace instead, so the README says to add it with `/plugin marketplace add Code-My-Spec/plugins` and `/plugin install foreman@codemyspec`.

### Answers, round 1 (interview-2800b1bd)

- Is this what you want built? Yes, that is right.
- The install and add commands do not work yet. Should this land now anyway? Land it now with these commands; the listing and the brew formula are published separately.
- If Claude is asked to start Foreman and the current folder holds no factory, what should it do? Ask which folder holds the factory, and start it there.
- What should Claude say to someone who is not on a Mac with Apple silicon? Say Foreman does not run there yet, and do not try to install it.
