//! What the screen shows, as plain data made from what is kept. A send-back
//! is listed only where the owner said one exists, and nothing here says a
//! line was agreed.
use factory::{Config, Factory, State as WorkState, Step, Traveler};

use super::{
    book::{actor, Actor},
    folder::Opened,
    store::State,
};

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Screen {
    pub focus: Option<LineView>,
    pub others: Vec<String>,
    pub hold: HoldView,
    /// An opened factory folder, as it is; shown in place of the line above.
    pub factory: Option<FactoryView>,
}

/// A line's name, and its stations each with who does it.
pub type LineStations = (String, Vec<(String, Option<String>)>);

#[derive(Clone, Debug, Default, PartialEq)]
pub struct FactoryView {
    /// Each line: its name, and its stations with who does each.
    pub lines: Vec<LineStations>,
    pub workers: Vec<WorkerView>,
    pub workflows: Vec<(String, Vec<StepView>)>,
    pub kinds: Vec<KindView>,
    pub hold: HoldView,
    pub works: Vec<WorkView>,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct KindView {
    pub kind: String,
    pub route: Vec<Stop>,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Stop {
    pub at: String,
    pub run: Option<String>,
    /// (outcome, the station it goes back to)
    pub goes_back: Vec<(String, String)>,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct WorkView {
    pub name: String,
    pub kind: String,
    pub station: String,
    pub state: String,
    pub about: String,
    /// Set at the hold: the step and how it ended.
    pub stopped: Option<String>,
    pub rows: Vec<Row>,
}

/// One step a work went through.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Row {
    pub station: String,
    pub step: String,
    pub who: String,
    pub verdict: String,
    pub note: String,
    /// Where the line sent the work back to, for this ending.
    pub back_to: Option<String>,
}

fn step_of<'a>(config: &'a Config, t: &Traveler, station: &str, name: &str) -> Option<&'a Step> {
    let run = if station == "hold" {
        config.hold.run.as_deref()
    } else {
        config
            .routing(&t.kind, t.version)?
            .operations
            .iter()
            .find(|o| o.at == station)?
            .run
            .as_deref()
    };
    config.workflow(run?)?.steps.iter().find(|s| s.name == name)
}

fn who_is(step: Option<&Step>) -> String {
    match step.map(|s| actor(&s.actor)) {
        Some(Actor::Agent) => "agent".into(),
        Some(Actor::Script) => "script".into(),
        Some(Actor::Human(Some(name))) => name,
        Some(Actor::Human(None)) => "a person".into(),
        None => "the factory".into(),
    }
}

fn work(config: &Config, f: &Factory, t: &Traveler) -> WorkView {
    let state = if t.state == WorkState::Finished {
        "done".to_string()
    } else if let Some(step) = f
        .waits(&t.key)
        .or_else(|| f.step(&t.key))
        .filter(|s| matches!(actor(&s.actor), Actor::Human(_)))
    {
        // A person's step is theirs from the moment it is next, even before the
        // harness has set the work down to wait for them.
        match actor(&step.actor) {
            Actor::Human(Some(name)) => format!("waiting on {name}"),
            _ => "waiting on you".to_string(),
        }
    } else if let Some(step) = f.step(&t.key) {
        format!("working on {}", step.name)
    } else {
        "queued".to_string()
    };
    let mut rows = vec![];
    for e in t.evidence.iter().filter(|e| e.name != "arrived") {
        let step = step_of(config, t, &e.station, &e.name);
        let back_to = config
            .routing(&t.kind, t.version)
            .and_then(|r| r.operations.iter().find(|o| o.at == e.station))
            .and_then(|o| o.on.get(&e.verdict))
            .or_else(|| step.and_then(|s| s.on.get(&e.verdict)))
            .cloned();
        rows.push(Row {
            station: e.station.clone(),
            step: e.name.clone(),
            who: who_is(step),
            verdict: e.verdict.clone(),
            note: e.note.clone(),
            back_to,
        });
    }
    let stopped = (t.station == "hold" && t.state != WorkState::Finished).then(|| {
        rows.iter()
            .rev()
            .find(|r| r.station != "hold")
            .map(|r| {
                format!(
                    "stopped at the hold: {} ended {}: {}",
                    r.step, r.verdict, r.note
                )
            })
            .unwrap_or_else(|| "stopped at the hold".to_string())
    });
    WorkView {
        name: t.key.clone(),
        kind: t.kind.clone(),
        station: t.station.clone(),
        state,
        about: t.note.clone().unwrap_or_default(),
        stopped,
        rows,
    }
}

/// An opened factory folder and the work on its line, as the screen shows it.
pub fn factory(opened: &Opened, travelers: &[Traveler]) -> FactoryView {
    let config = &opened.config;
    let lines = config
        .lines
        .iter()
        .map(|l| {
            (
                l.name.clone(),
                l.stations
                    .iter()
                    .map(|s| (s.name.clone(), s.worker.clone()))
                    .collect(),
            )
        })
        .collect();
    let workers = config
        .workers
        .iter()
        .map(|w| WorkerView {
            name: w.name.clone(),
            human: w.person,
        })
        .collect();
    let workflows = config
        .workflows
        .iter()
        .map(|w| {
            let steps = w
                .steps
                .iter()
                .map(|step| {
                    let kit = opened
                        .kit
                        .iter()
                        .find(|k| k.workflow == w.name && k.step == step.name);
                    let (kind, person) = match actor(&step.actor) {
                        Actor::Agent => ("agent", None),
                        Actor::Script => ("script", None),
                        Actor::Human(name) => ("human", name),
                    };
                    let agent = kind == "agent";
                    StepView {
                        name: step.name.clone(),
                        kind,
                        person,
                        told: kit.map(|k| k.told.clone()).unwrap_or_default(),
                        skills: kit
                            .filter(|_| agent)
                            .map(|k| k.skills.clone())
                            .unwrap_or_default(),
                        mcp_servers: kit
                            .filter(|_| agent)
                            .map(|k| k.mcp_servers.clone())
                            .unwrap_or_default(),
                        plugins: kit
                            .filter(|_| agent)
                            .map(|k| k.plugins.clone())
                            .unwrap_or_default(),
                        goes_back: step
                            .on
                            .iter()
                            .map(|(o, to)| (o.clone(), to.clone()))
                            .collect(),
                    }
                })
                .collect();
            (w.name.clone(), steps)
        })
        .collect();
    let mut kinds: Vec<KindView> = vec![];
    for r in &config.routings {
        if kinds.iter().any(|k| k.kind == r.kind) {
            continue;
        }
        let Some(latest) = config.latest(&r.kind) else {
            continue;
        };
        kinds.push(KindView {
            kind: r.kind.clone(),
            route: latest
                .operations
                .iter()
                .map(|o| Stop {
                    at: o.at.clone(),
                    run: o.run.clone(),
                    goes_back: o.on.iter().map(|(k, v)| (k.clone(), v.clone())).collect(),
                })
                .collect(),
        });
    }
    let mut ordered: Vec<&Traveler> = travelers.iter().collect();
    ordered.sort_by_key(|t| t.position);
    let works = match Factory::load(config.clone(), travelers.to_vec()) {
        Ok(f) => ordered.iter().map(|t| work(config, &f, t)).collect(),
        Err(_) => vec![],
    };
    FactoryView {
        lines,
        workers,
        workflows,
        kinds,
        hold: HoldView {
            worker: config.hold.worker.clone(),
            run: config.hold.run.clone(),
        },
        works,
    }
}

#[derive(Clone, Debug, PartialEq)]
pub struct LineView {
    pub name: String,
    pub stations: Vec<StationView>,
}

#[derive(Clone, Debug, PartialEq)]
pub struct StationView {
    pub name: String,
    pub worker: Option<WorkerView>,
    pub steps: Vec<StepView>,
    pub send_backs: Vec<SendBack>,
}

#[derive(Clone, Debug, PartialEq)]
pub struct WorkerView {
    pub name: String,
    pub human: bool,
}

#[derive(Clone, Debug, PartialEq)]
pub struct StepView {
    pub name: String,
    /// `agent`, `script` or `human`.
    pub kind: &'static str,
    /// The human's name, where one was given.
    pub person: Option<String>,
    pub told: String,
    pub skills: Vec<String>,
    pub mcp_servers: Vec<String>,
    pub plugins: Vec<String>,
    /// (outcome, the step it goes back to)
    pub goes_back: Vec<(String, String)>,
}

#[derive(Clone, Debug, PartialEq)]
pub struct SendBack {
    pub outcome: String,
    pub to: String,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct HoldView {
    pub worker: Option<String>,
    pub run: Option<String>,
}

pub fn screen(st: &State) -> Screen {
    let config = &st.config;
    let focus_name = st
        .focus
        .as_ref()
        .filter(|f| config.lines.iter().any(|l| &l.name == *f))
        .or_else(|| config.lines.first().map(|l| &l.name))
        .cloned();
    let focus = focus_name.as_ref().and_then(|name| {
        let line = config.lines.iter().find(|l| &l.name == name)?;
        let stations = line
            .stations
            .iter()
            .map(|station| {
                let worker = station.worker.as_ref().map(|w| WorkerView {
                    name: w.clone(),
                    human: config.workers.iter().any(|x| &x.name == w && x.person),
                });
                let mut run_here: Vec<&str> = vec![];
                let mut send_backs: Vec<SendBack> = vec![];
                for routing in &config.routings {
                    for op in routing.operations.iter().filter(|o| o.at == station.name) {
                        if let Some(run) = op.run.as_deref() {
                            if !run_here.contains(&run) {
                                run_here.push(run);
                            }
                        }
                        for (outcome, to) in &op.on {
                            let back = SendBack {
                                outcome: outcome.clone(),
                                to: to.clone(),
                            };
                            if !send_backs.contains(&back) {
                                send_backs.push(back);
                            }
                        }
                    }
                }
                let mut steps = vec![];
                for run in run_here {
                    let Some(w) = config.workflow(run) else {
                        continue;
                    };
                    for step in &w.steps {
                        let kit = st
                            .kit
                            .iter()
                            .find(|k| k.workflow == w.name && k.step == step.name);
                        let (kind, person) = match actor(&step.actor) {
                            Actor::Agent => ("agent", None),
                            Actor::Script => ("script", None),
                            Actor::Human(name) => ("human", name),
                        };
                        let agent = kind == "agent";
                        steps.push(StepView {
                            name: step.name.clone(),
                            kind,
                            person,
                            told: kit.map(|k| k.told.clone()).unwrap_or_default(),
                            skills: kit
                                .filter(|_| agent)
                                .map(|k| k.skills.clone())
                                .unwrap_or_default(),
                            mcp_servers: kit
                                .filter(|_| agent)
                                .map(|k| k.mcp_servers.clone())
                                .unwrap_or_default(),
                            plugins: kit
                                .filter(|_| agent)
                                .map(|k| k.plugins.clone())
                                .unwrap_or_default(),
                            goes_back: step
                                .on
                                .iter()
                                .map(|(o, to)| (o.clone(), to.clone()))
                                .collect(),
                        });
                    }
                }
                StationView {
                    name: station.name.clone(),
                    worker,
                    steps,
                    send_backs,
                }
            })
            .collect();
        Some(LineView {
            name: line.name.clone(),
            stations,
        })
    });
    let others = config
        .lines
        .iter()
        .filter(|l| Some(&l.name) != focus_name.as_ref())
        .map(|l| l.name.clone())
        .collect();
    Screen {
        focus,
        others,
        hold: HoldView {
            worker: config.hold.worker.clone(),
            run: config.hold.run.clone(),
        },
        factory: None,
    }
}
