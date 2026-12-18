//! What the chat does in place of the folder's `./desk`: open a factory
//! folder, order work, say what is waiting, answer a step that is a person's,
//! and send a held work back or on. The harness moves the work; the folder's
//! own program does each agent's and script's step. Nothing here does one.
use std::sync::{Mutex, MutexGuard, PoisonError};

use factory::{Evidence, Factory, State as WorkState, Traveler};
use sqlx::SqlitePool;

use super::{
    folder::{self, Opened},
    folder::{actor, Actor},
    plant::Plant,
    refuse, store, Error, Result,
};

const HOLD: &str = "hold";

/// The name of the line of evidence that says a work was passed on from the hold.
pub const PASSED: &str = "passed on";

struct Open {
    opened: Opened,
    plant: Plant,
}

/// The one factory folder open now.
static OPEN: Mutex<Option<Open>> = Mutex::new(None);

fn lock() -> MutexGuard<'static, Option<Open>> {
    OPEN.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Every call to the harness blocks, so it runs off the async executor.
async fn blocking<T: Send + 'static>(f: impl FnOnce() -> Result<T> + Send + 'static) -> Result<T> {
    match tokio::task::spawn_blocking(f).await {
        Ok(r) => r,
        Err(_) => refuse("something went wrong"),
    }
}

fn with<T>(f: impl FnOnce(&Open) -> Result<T>) -> Result<T> {
    let guard = lock();
    match guard.as_ref() {
        Some(o) => f(o),
        None => refuse("no factory folder is open yet: tell me which folder your factory is in"),
    }
}

fn loaded(o: &Open) -> Result<Factory> {
    Factory::load(o.opened.config.clone(), o.plant.travelers()?).map_err(Error::Refused)
}

/// Stops what Foreman started for the open folder, and forgets the folder. A
/// factory it found already running is left running.
pub fn close() {
    drop(lock().take());
}

/// Whether a folder is open.
pub fn is_open() -> bool {
    lock().is_some()
}

/// The factory as opened, and the work on its line now.
pub struct Snap {
    pub opened: Opened,
    pub travelers: Vec<Traveler>,
}

pub async fn snapshot() -> Option<Snap> {
    blocking(|| {
        with(|o| {
            Ok(Snap {
                opened: o.opened.clone(),
                travelers: o.plant.travelers()?,
            })
        })
    })
    .await
    .ok()
}

fn start(path: &str) -> Result<(String, String)> {
    let opened = folder::open(path)?;
    drop(lock().take());
    let plant = Plant::start(&opened)?;
    let kinds = kinds(&opened.config);
    let mut said = format!(
        "Opened the factory: {} lines, {} workers, kinds of work {}.",
        opened.config.lines.len(),
        opened.config.workers.len(),
        kinds.join(", ")
    );
    if !plant.started() {
        said.push_str(" It is using the factory already running, and started nothing.");
    }
    let at = opened.path.to_string_lossy().into_owned();
    *lock() = Some(Open { opened, plant });
    Ok((said, at))
}

/// Opens the folder at `path` and runs it as its own `./up` does.
pub async fn open_folder(db: &SqlitePool, path: &str) -> Result<String> {
    let path = path.to_string();
    let (said, at) = blocking(move || start(&path)).await?;
    store::save_folder(db, &at).await?;
    Ok(said)
}

/// On start: opens the folder opened last, if it is still a factory.
pub async fn reopen(db: &SqlitePool) {
    if let Ok(Some(path)) = store::load_folder(db).await {
        let _ = blocking(move || start(&path)).await;
    }
}

fn kinds(config: &factory::Config) -> Vec<String> {
    let mut kinds: Vec<String> = vec![];
    for r in &config.routings {
        if !kinds.contains(&r.kind) {
            kinds.push(r.kind.clone());
        }
    }
    kinds
}

/// Orders a piece of work: at the first station of its kind's newest route.
pub async fn order(kind: &str, name: &str, about: &str) -> Result<String> {
    let (kind, name, about) = (
        kind.trim().to_string(),
        name.trim().to_string(),
        about.to_string(),
    );
    blocking(move || {
        with(|o| {
            let kinds = kinds(&o.opened.config);
            if kind.is_empty() || !kinds.contains(&kind) {
                return refuse(&format!(
                    "say which kind of work it is: the kinds are {}",
                    kinds.join(", ")
                ));
            }
            if name.is_empty() {
                return refuse("a piece of work needs a short name");
            }
            if !name
                .chars()
                .all(|c| c.is_alphanumeric() || matches!(c, '-' | '_' | '.'))
            {
                return refuse("a name is letters, numbers, - and _ only, with no spaces");
            }
            if let Some(t) = o.plant.travelers()?.iter().find(|t| t.key == name) {
                if t.kind != kind {
                    return refuse(&format!(
                        "{name} was a {}, and the factory keeps that kind: use another name",
                        t.kind
                    ));
                }
                if t.state != WorkState::Finished {
                    return refuse(&format!("{name} is already on the line"));
                }
            }
            let Some(first) = o
                .opened
                .config
                .latest(&kind)
                .and_then(|r| r.operations.first())
                .map(|op| op.at.clone())
            else {
                return refuse(&format!("the route for {kind} has no station"));
            };
            o.plant.order(&kind, &name, &first, &about)?;
            Ok(format!("Ordered {name} ({kind}) at {first}."))
        })
    })
    .await
}

fn last_note(t: &Traveler) -> String {
    t.evidence
        .iter()
        .rev()
        .find(|e| e.name != "arrived")
        .map(|e| format!("{} {}: {}", e.name, e.verdict, e.note))
        .unwrap_or_default()
}

/// Every work waiting on the owner, and every one stopped at the hold.
pub async fn waiting() -> Result<String> {
    blocking(|| {
        with(|o| {
            let f = loaded(o)?;
            let mut lines = vec![];
            for t in &f.travelers {
                if t.station == HOLD && t.state != WorkState::Finished {
                    lines.push(format!(
                        "{} ({}) is stopped at the hold, from {}: {}. Say retry to send it back, or pass to send it on.",
                        t.key,
                        t.kind,
                        t.held_from.as_deref().unwrap_or("somewhere"),
                        last_note(t)
                    ));
                } else if let Some(step) = f
                    .waits(&t.key)
                    // A person's step is theirs from the moment it is next, even
                    // before the harness has set the work down to wait: the screen
                    // says so, and so does this.
                    .or_else(|| {
                        (t.state != WorkState::Finished)
                            .then(|| f.step(&t.key))
                            .flatten()
                    })
                {
                    if let Actor::Human(who) = actor(&step.actor) {
                        lines.push(format!(
                            "{} ({}) waits at {} for {}: {}. {}",
                            t.key,
                            t.kind,
                            t.station,
                            who.as_deref().unwrap_or("you"),
                            step.name,
                            last_note(t)
                        ));
                    }
                }
            }
            if lines.is_empty() {
                Ok("Nothing is waiting on you.".into())
            } else {
                Ok(lines.join("\n"))
            }
        })
    })
    .await
}

/// Everything that has happened to a work, as words.
pub async fn show_work(name: &str) -> Result<String> {
    let name = name.to_string();
    blocking(move || {
        with(|o| {
            let f = loaded(o)?;
            let Some(t) = f.get(&name) else {
                return refuse(&format!("nothing named {name} is on the line"));
            };
            let mut out = format!("{} ({}) is at {}.\n", t.key, t.kind, t.station);
            for e in t.evidence.iter().filter(|e| e.name != "arrived") {
                out.push_str(&format!(
                    "{}: {} {} {}\n",
                    e.station, e.name, e.verdict, e.note
                ));
            }
            Ok(out)
        })
    })
    .await
}

/// A person's step is theirs from the moment it is next, a moment before the
/// harness sets the work down to wait for them: give it that moment.
fn await_parked(o: &Open, name: &str) {
    for _ in 0..50 {
        let Ok(f) = loaded(o) else { return };
        let coming = f.waits(name).is_none()
            && f.step(name)
                .is_some_and(|s| matches!(actor(&s.actor), Actor::Human(_)));
        if !coming {
            return;
        }
        std::thread::sleep(std::time::Duration::from_millis(100));
    }
}

/// The owner's answer to the step a work waits at.
pub async fn answer(name: &str, outcome: &str, note: &str) -> Result<String> {
    let (name, outcome, note) = (name.to_string(), outcome.to_string(), note.to_string());
    let waited = name.clone();
    blocking(move || {
        with(|o| {
            await_parked(o, &waited);
            Ok(())
        })
    })
    .await?;
    blocking(move || {
        with(|o| {
            let f = loaded(o)?;
            let Some(t) = f.get(&name) else {
                return refuse(&format!("nothing named {name} is on the line"));
            };
            if t.station == HOLD {
                return refuse(&format!(
                    "{name} is stopped at the hold: say retry to send it back where it was, or pass to send it on"
                ));
            }
            let Some(step) = f.waits(&name) else {
                return refuse(&format!(
                    "{name} is at {}, and no step of yours waits there: the factory does the steps that are not yours",
                    t.station
                ));
            };
            if matches!(actor(&step.actor), Actor::Agent | Actor::Script) {
                return refuse(&format!("{} is not a step of yours", step.name));
            }
            let said = Evidence::new(&step.name, &outcome).note(&note);
            o.plant.evidence(&name, &[said])?;
            Ok(format!("Recorded: {} {outcome} at {}.", step.name, t.station))
        })
    })
    .await
}

/// What the owner says of a work stopped at the hold: retry or pass.
pub async fn at_hold(name: &str, retry: bool, why: &str) -> Result<String> {
    let (name, why) = (name.to_string(), why.to_string());
    blocking(move || {
        with(|o| {
            let f = loaded(o)?;
            let Some(t) = f.get(&name) else {
                return refuse(&format!("nothing named {name} is on the line"));
            };
            if t.station != HOLD {
                return refuse(&format!("{name} is at {}, not at the hold", t.station));
            }
            let config = &o.opened.config;
            if retry {
                let Some(step) = config
                    .hold
                    .run
                    .as_deref()
                    .and_then(|run| config.workflow(run))
                    .and_then(|w| w.steps.first())
                else {
                    return refuse("the hold has no workflow to run");
                };
                let said = Evidence::new(&step.name, "done").note(&why);
                o.plant.evidence(&name, &[said])?;
                Ok(format!("{name} goes back where it was."))
            } else {
                let Some(from) = t.held_from.clone() else {
                    return refuse(&format!("{name} did not come to the hold from a station"));
                };
                let ops = config
                    .routing(&t.kind, t.version)
                    .map(|r| r.operations.clone())
                    .unwrap_or_default();
                let next = ops
                    .iter()
                    .position(|op| op.at == from)
                    .and_then(|i| ops.get(i + 1));
                let Some(next) = next else {
                    return refuse(&format!("there is no station after {from}"));
                };
                o.plant.order(&t.kind, &name, &next.at, "")?;
                let said = Evidence::new(PASSED, "done")
                    .note(&format!("passed on from the {HOLD} to {}", next.at));
                o.plant.evidence(&name, &[said])?;
                Ok(format!("{name} is passed on to {}.", next.at))
            }
        })
    })
    .await
}
