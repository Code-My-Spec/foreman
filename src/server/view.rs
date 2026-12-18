//! What the screen shows, as plain data made from what is kept. A send-back
//! is listed only where the owner said one exists, and nothing here says a
//! line was agreed.
use super::{
    book::{actor, Actor},
    store::State,
};

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Screen {
    pub focus: Option<LineView>,
    pub others: Vec<String>,
    pub hold: HoldView,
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
    }
}
