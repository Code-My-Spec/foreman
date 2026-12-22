//! What the screen shows, as plain data made from what is kept: a board of the
//! opened factory folder. A send-back is listed only where the factory's own
//! line says one exists, and nothing here says a line was agreed.
use factory::{Config, Factory, Line, State as WorkState, Traveler};

use super::folder::{actor, Actor, Opened};

/// How many done works the last column shows; the rest are counted.
pub const SHOWN_DONE: usize = 3;

/// A column with more cards than this draws every card as one line.
pub const COMPACT_ABOVE: usize = 5;

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Screen {
    /// The opened factory folder's board; none when no folder is open.
    pub factory: Option<FactoryView>,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct FactoryView {
    /// A line's name and how many of it there are, over the columns of its stations.
    pub bands: Vec<Band>,
    /// One column for each station, in the order of the lines, and one for each stock: before the line that takes
    /// from it, or after the last line that ends in it.
    pub columns: Vec<Column>,
    pub backs: Vec<Back>,
    /// How many rows the send-backs need so none lies on another.
    pub back_lanes: usize,
    pub hold: Hold,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Band {
    pub name: String,
    pub from: usize,
    pub span: usize,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Column {
    pub station: String,
    /// Work rests here for a line to take, the top first; nobody works here.
    pub stock: bool,
    pub who: Option<String>,
    pub steps: Vec<String>,
    pub cards: Vec<Card>,
    /// Done works not shown as a card.
    pub more_done: usize,
    /// Many cards in this column: each is drawn as one line.
    pub compact: bool,
    /// In a compact column, the state most lines say, written once.
    pub shared: Option<Shared>,
}

/// The state most one-line cards of a station say.
#[derive(Clone, Debug, PartialEq)]
pub struct Shared {
    pub words: String,
    pub mood: Mood,
    pub count: usize,
    /// Every card says it.
    pub all: bool,
}

/// Whether a compact card must say its state itself: it differs from the shared one.
pub fn says_state(column: &Column, card: &Card) -> bool {
    match &column.shared {
        Some(shared) => card.words != shared.words,
        None => true,
    }
}

fn shared_state(cards: &[Card]) -> Option<Shared> {
    let mut best: Option<Shared> = None;
    for card in cards {
        let count = cards.iter().filter(|c| c.words == card.words).count();
        if best.as_ref().is_none_or(|b| count > b.count) {
            best = Some(Shared {
                words: card.words.clone(),
                mood: card.mood,
                count,
                all: count == cards.len(),
            });
        }
    }
    best
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Mood {
    Queued,
    Working,
    Waiting,
    Done,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Card {
    pub name: String,
    pub kind: String,
    pub mood: Mood,
    /// The state in a word: `working`, `waiting on maya`, `done`.
    pub words: String,
}

/// Work may be sent back from the station `from` to the earlier `to`.
#[derive(Clone, Debug, PartialEq)]
pub struct Back {
    pub from: usize,
    pub to: usize,
    pub word: String,
    pub lane: usize,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Hold {
    pub who: Option<String>,
    pub stopped: Vec<Stopped>,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Stopped {
    pub name: String,
    pub kind: String,
    pub why: String,
}

fn card_of(f: &Factory, t: &Traveler) -> Card {
    let (mood, words) = if at_the_end(&f.config, t) {
        (Mood::Done, "done".to_string())
    } else if let Some(step) = f
        .waits(&t.key)
        .or_else(|| f.step(&t.key))
        .filter(|s| matches!(actor(&s.actor), Actor::Human(_)))
    {
        // A person's step is theirs from the moment it is next, even before the
        // harness has set the work down to wait for them.
        match actor(&step.actor) {
            Actor::Human(Some(name)) => (Mood::Waiting, format!("waiting on {name}")),
            _ => (Mood::Waiting, "waiting on you".to_string()),
        }
    } else if f.step(&t.key).is_some() {
        (Mood::Working, "working".to_string())
    } else {
        (Mood::Queued, "queued".to_string())
    };
    Card {
        name: t.key.clone(),
        kind: t.kind.clone(),
        mood,
        words,
    }
}

/// Where the last step the work went through, outside the hold, ended it.
fn why_stopped(t: &Traveler) -> String {
    t.evidence
        .iter()
        .rev()
        .find(|e| e.name != "arrived" && e.station != "hold")
        .map_or_else(
            || "stopped".to_string(),
            |e| format!("{} {}: {}", e.name, e.verdict, e.note),
        )
}

/// Finished at the last place of its route: nothing takes it on from there.
fn at_the_end(config: &Config, t: &Traveler) -> bool {
    let route = config
        .routing(&t.kind, t.version)
        .or_else(|| config.latest(&t.kind));
    t.state == WorkState::Finished
        && route
            .and_then(|r| r.operations.last())
            .is_none_or(|last| last.at == t.station)
}

/// Whether a route goes from one of `from` straight to one of `to`.
fn leads(config: &Config, from: &dyn Fn(&str) -> bool, to: &dyn Fn(&str) -> bool) -> bool {
    config.routings.iter().any(|r| {
        r.operations
            .windows(2)
            .any(|w| matches!(w, [a, b] if from(&a.at) && to(&b.at)))
    })
}

fn on(line: &Line, place: &str) -> bool {
    line.stations.iter().any(|s| s.name == place)
}

/// Whether some line takes from `stock`.
fn feeds_a_line(config: &Config, stock: &str) -> bool {
    config
        .lines
        .iter()
        .any(|l| leads(config, &|a| a == stock, &|b| on(l, b)))
}

fn steps_at(config: &Config, station: &str) -> Vec<String> {
    config
        .routings
        .iter()
        .flat_map(|r| r.operations.iter())
        .find(|o| o.at == station && o.run.is_some())
        .and_then(|o| o.run.as_deref())
        .and_then(|run| config.workflow(run))
        .map(|w| w.steps.iter().map(|s| s.name.clone()).collect())
        .unwrap_or_default()
}

fn columns_of(config: &Config) -> (Vec<Band>, Vec<Column>) {
    let mut bands = vec![];
    let mut columns: Vec<Column> = vec![];
    let stock = |name: &String| Column {
        station: name.clone(),
        stock: true,
        ..Column::default()
    };
    let lines: Vec<&Line> = config
        .lines
        .iter()
        .filter(|l| !l.stations.is_empty())
        .collect();
    for (i, line) in lines.iter().enumerate() {
        for name in &config.stocks {
            let feeds = leads(config, &|a| a == name, &|b| on(line, b));
            if feeds && !columns.iter().any(|c| c.station == *name) {
                columns.push(stock(name));
            }
        }
        bands.push(Band {
            name: match line.count {
                0 => line.name.clone(),
                n => format!("{} × {n}", line.name),
            },
            from: columns.len(),
            span: line.stations.len(),
        });
        for s in &line.stations {
            columns.push(Column {
                station: s.name.clone(),
                who: Some(s.worker.clone()),
                steps: steps_at(config, &s.name),
                ..Column::default()
            });
        }
        // Where work ends up stands after the last line that puts work there.
        let puts = |l: &Line, name: &str| leads(config, &|a| on(l, a), &|b| b == name);
        for name in &config.stocks {
            if puts(line, name)
                && !feeds_a_line(config, name)
                && !lines.iter().skip(i + 1).any(|l| puts(l, name))
            {
                columns.push(stock(name));
            }
        }
    }
    // A stock no route goes through.
    for name in &config.stocks {
        if !columns.iter().any(|c| c.station == *name) {
            columns.push(stock(name));
        }
    }
    (bands, columns)
}

/// Each send-back the factory's routes say, once, to an earlier station.
fn backs_of(config: &Config, columns: &[Column]) -> (Vec<Back>, usize) {
    let index = |name: &str| columns.iter().position(|c| c.station == name);
    let mut seen: Vec<(usize, usize, String)> = vec![];
    let mut kinds: Vec<&str> = vec![];
    for r in &config.routings {
        if !kinds.contains(&r.kind.as_str()) {
            kinds.push(&r.kind);
        }
    }
    for kind in kinds {
        let Some(route) = config.latest(kind) else {
            continue;
        };
        for o in &route.operations {
            let Some(from) = index(&o.at) else { continue };
            let mut ons: Vec<(&String, &String)> = o.on.iter().collect();
            ons.sort();
            for (outcome, to) in ons {
                let Some(to) = index(to) else { continue };
                if to < from && !seen.iter().any(|s| *s == (from, to, outcome.clone())) {
                    seen.push((from, to, outcome.clone()));
                }
            }
        }
    }
    // Shortest first; each takes the first lane that has nothing over its columns.
    seen.sort_by_key(|(from, to, _)| (from - to, *to));
    let mut backs: Vec<Back> = vec![];
    for (from, to, word) in seen {
        let mut lane = 0;
        while backs
            .iter()
            .any(|b| b.lane == lane && b.to <= from && to <= b.from)
        {
            lane += 1;
        }
        backs.push(Back {
            from,
            to,
            word,
            lane,
        });
    }
    let lanes = backs.iter().map(|b| b.lane + 1).max().unwrap_or(0);
    (backs, lanes)
}

/// Waiting on a person first, then the rest, the oldest first; of the done
/// ones only the latest `SHOWN_DONE` are cards, and the rest are counted.
fn order_cards(column: &mut Column) {
    column.cards.sort_by_key(|c| c.mood != Mood::Waiting);
    let done = column.cards.iter().filter(|c| c.mood == Mood::Done).count();
    let mut hide = done.saturating_sub(SHOWN_DONE);
    column.more_done = hide;
    column.cards.retain(|c| {
        if c.mood == Mood::Done && hide > 0 {
            hide -= 1;
            false
        } else {
            true
        }
    });
}

/// An opened factory folder and the work on its line, as the board shows it.
pub fn factory(opened: &Opened, travelers: &[Traveler]) -> FactoryView {
    let config = &opened.config;
    let (bands, mut columns) = columns_of(config);
    let (backs, back_lanes) = backs_of(config, &columns);
    let mut hold = Hold {
        who: config.hold.worker.clone(),
        stopped: vec![],
    };
    let mut ordered: Vec<&Traveler> = travelers.iter().collect();
    ordered.sort_by_key(|t| t.position);
    if let Ok(f) = Factory::load(config.clone(), travelers.to_vec()) {
        for t in ordered {
            let finished = t.state == WorkState::Finished;
            if t.station == "hold" && !finished {
                hold.stopped.push(Stopped {
                    name: t.key.clone(),
                    kind: t.kind.clone(),
                    why: why_stopped(t),
                });
                continue;
            }
            let at = columns
                .iter()
                .position(|c| c.station == t.station)
                .unwrap_or(0);
            if let Some(column) = columns.get_mut(at) {
                column.cards.push(card_of(&f, t));
            }
        }
    }
    for column in &mut columns {
        // Waiting in stock is on word from outside, with nothing left for the factory to do: it is done.
        if column.stock && !feeds_a_line(config, &column.station) {
            for card in column.cards.iter_mut().filter(|c| c.mood == Mood::Queued) {
                card.mood = Mood::Done;
                card.words = "done".to_string();
            }
        }
        order_cards(column);
        column.compact = column.cards.len() > COMPACT_ABOVE;
        column.shared = if column.compact {
            shared_state(&column.cards)
        } else {
            None
        };
    }
    FactoryView {
        bands,
        columns,
        backs,
        back_lanes,
        hold,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_stock_stands_before_the_line_that_takes_from_it_and_what_rests_there_is_not_done() {
        let config: Config = serde_json::from_str(
            r#"{"stocks": ["orders", "specs", "landed"],
                "lines": [{"name": "product", "count": 1, "stations": [{"name": "specify", "worker": "writer"}]},
                          {"name": "production", "count": 4, "stations": [{"name": "build", "worker": "coder"}]}],
                "workers": [{"name": "writer"}, {"name": "coder"}],
                "workflows": [{"name": "write", "steps": [{"name": "write", "actor": "agent"}]}],
                "routings": [{"kind": "app", "version": 1, "operations": [{"at": "orders"}, {"at": "specify", "run": "write"},
                    {"at": "specs"}, {"at": "build", "run": "write"}, {"at": "landed"}]}]}"#,
        )
        .unwrap();
        let mut f = Factory::new(config.clone()).unwrap();
        f.place("app", "a", "specs").unwrap();
        f.place("app", "b", "landed").unwrap();
        let opened = Opened {
            path: "".into(),
            config,
            perform: vec![],
            free: vec![],
        };
        let seen = factory(&opened, &f.travelers);

        let names: Vec<&str> = seen.columns.iter().map(|c| c.station.as_str()).collect();
        assert_eq!(names, ["orders", "specify", "specs", "build", "landed"]);
        let bands: Vec<(&str, usize)> = seen
            .bands
            .iter()
            .map(|b| (b.name.as_str(), b.from))
            .collect();
        assert_eq!(bands, [("product × 1", 1), ("production × 4", 3)]);
        assert_eq!(
            (seen.columns[2].cards[0].mood, seen.columns[4].cards[0].mood),
            (Mood::Queued, Mood::Done)
        );
    }
}
