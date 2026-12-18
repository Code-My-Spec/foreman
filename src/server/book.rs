//! The line book: every rule about the line and its kit, once. A rule that
//! says no says why in the owner's words, and nothing is changed or saved.
use factory::{Config, Hold, Line, Operation, Routing, Station, Step, Worker, Workflow};
use sqlx::SqlitePool;

use super::{
    refuse,
    store::{self, Kit, State},
    Error, Result,
};

/// Who does a step, read from the factory's free word for it.
#[derive(Clone, Debug, PartialEq)]
pub enum Actor {
    Agent,
    Script,
    /// A person, with the name the owner gave if one was given.
    Human(Option<String>),
}

/// `agent` is an agent, `script` is a script, anything else is a human and the
/// word is their name; `human` alone is a human with no name given.
pub fn actor(word: &str) -> Actor {
    match word.trim() {
        "agent" => Actor::Agent,
        "script" => Actor::Script,
        "" | "human" => Actor::Human(None),
        name => Actor::Human(Some(name.to_string())),
    }
}

/// Loads, lets `f` change what is kept, checks the factory still holds
/// together, and saves. A refusal at any point changes nothing.
pub async fn edit(db: &SqlitePool, f: impl FnOnce(&mut State) -> Result<String>) -> Result<String> {
    let mut state = store::load(db).await?;
    let said = f(&mut state)?;
    check(&state.config)?;
    store::save(db, &state).await?;
    Ok(said)
}

/// The factory's own check. A workflow the owner has named and not yet given
/// steps is allowed: steps are said after it.
fn check(config: &Config) -> Result<()> {
    let mut config = config.clone();
    for w in &mut config.workflows {
        if w.steps.is_empty() {
            w.steps.push(Step {
                name: "(none yet)".into(),
                ..Step::default()
            });
        }
    }
    config.validate().map_err(Error::Refused)
}

fn named(name: &str) -> Result<()> {
    if name.trim().is_empty() {
        return refuse("a name cannot be empty");
    }
    Ok(())
}

fn line_mut<'a>(st: &'a mut State, line: &str) -> Result<&'a mut Line> {
    st.config
        .lines
        .iter_mut()
        .find(|l| l.name == line)
        .ok_or_else(|| Error::Refused(format!("there is no line {line}")))
}

fn workflow_mut<'a>(st: &'a mut State, workflow: &str) -> Result<&'a mut Workflow> {
    st.config
        .workflows
        .iter_mut()
        .find(|w| w.name == workflow)
        .ok_or_else(|| Error::Refused(format!("there is no workflow {workflow}")))
}

fn step_actor(st: &State, workflow: &str, step: &str) -> Result<Actor> {
    let w = st
        .config
        .workflow(workflow)
        .ok_or_else(|| Error::Refused(format!("there is no workflow {workflow}")))?;
    let s = w
        .steps
        .iter()
        .find(|s| s.name == step)
        .ok_or_else(|| Error::Refused(format!("workflow {workflow} has no step {step}")))?;
    Ok(actor(&s.actor))
}

fn kit_mut<'a>(st: &'a mut State, workflow: &str, step: &str) -> &'a mut Kit {
    let at = match st
        .kit
        .iter()
        .position(|k| k.workflow == workflow && k.step == step)
    {
        Some(i) => i,
        None => {
            st.kit.push(Kit {
                workflow: workflow.into(),
                step: step.into(),
                ..Kit::default()
            });
            st.kit.len() - 1
        }
    };
    &mut st.kit[at]
}

/// A 1-based position, as the owner says it, as a place in a list of `len`.
fn place(position: Option<usize>, len: usize) -> usize {
    position.map_or(len, |p| p.saturating_sub(1).min(len))
}

pub fn add_line(st: &mut State, name: &str) -> Result<String> {
    named(name)?;
    if st.config.lines.iter().any(|l| l.name == name) {
        return refuse(&format!("there is already a line {name}"));
    }
    st.config.lines.push(Line {
        name: name.into(),
        stations: vec![],
    });
    st.focus = Some(name.into());
    Ok(format!("Added the line {name}."))
}

pub fn remove_line(st: &mut State, name: &str) -> Result<String> {
    let before = st.config.lines.len();
    st.config.lines.retain(|l| l.name != name);
    if st.config.lines.len() == before {
        return refuse(&format!("there is no line {name}"));
    }
    if st.focus.as_deref() == Some(name) {
        st.focus = st.config.lines.first().map(|l| l.name.clone());
    }
    Ok(format!("Removed the line {name}."))
}

pub fn add_worker(st: &mut State, name: &str, person: bool) -> Result<String> {
    named(name)?;
    if st.config.workers.iter().any(|w| w.name == name) {
        return refuse(&format!("there is already a worker {name}"));
    }
    st.config.workers.push(Worker {
        name: name.into(),
        person,
    });
    Ok(format!("Added {name}."))
}

pub fn add_station(
    st: &mut State,
    line: &str,
    name: &str,
    worker: &str,
    position: Option<usize>,
) -> Result<String> {
    named(name)?;
    if !st.config.workers.iter().any(|w| w.name == worker) {
        return refuse(&format!("there is no worker {worker}"));
    }
    let l = line_mut(st, line)?;
    let at = place(position, l.stations.len());
    l.stations.insert(
        at,
        Station {
            name: name.into(),
            worker: Some(worker.into()),
            ..Station::default()
        },
    );
    Ok(format!(
        "Added the station {name} to {line}, done by {worker}."
    ))
}

pub fn remove_station(st: &mut State, line: &str, name: &str) -> Result<String> {
    let l = line_mut(st, line)?;
    let before = l.stations.len();
    l.stations.retain(|s| s.name != name);
    if l.stations.len() == before {
        return refuse(&format!("line {line} has no station {name}"));
    }
    Ok(format!("Removed the station {name}."))
}

pub fn move_station(st: &mut State, line: &str, name: &str, position: usize) -> Result<String> {
    let l = line_mut(st, line)?;
    let Some(from) = l.stations.iter().position(|s| s.name == name) else {
        return refuse(&format!("line {line} has no station {name}"));
    };
    let station = l.stations.remove(from);
    let at = place(Some(position), l.stations.len());
    l.stations.insert(at, station);
    Ok(format!("Moved {name} to place {}.", at + 1))
}

pub fn set_station_worker(
    st: &mut State,
    line: &str,
    station: &str,
    worker: &str,
) -> Result<String> {
    if !st.config.workers.iter().any(|w| w.name == worker) {
        return refuse(&format!("there is no worker {worker}"));
    }
    let l = line_mut(st, line)?;
    let Some(s) = l.stations.iter_mut().find(|s| s.name == station) else {
        return refuse(&format!("line {line} has no station {station}"));
    };
    s.worker = Some(worker.into());
    Ok(format!("{station} is now done by {worker}."))
}

pub fn add_workflow(st: &mut State, name: &str) -> Result<String> {
    named(name)?;
    if st.config.workflows.iter().any(|w| w.name == name) {
        return refuse(&format!("there is already a workflow {name}"));
    }
    st.config.workflows.push(Workflow {
        name: name.into(),
        steps: vec![],
    });
    Ok(format!("Added the workflow {name}."))
}

pub fn add_step(
    st: &mut State,
    workflow: &str,
    name: &str,
    who: &str,
    position: Option<usize>,
) -> Result<String> {
    named(name)?;
    let w = workflow_mut(st, workflow)?;
    let at = place(position, w.steps.len());
    w.steps.insert(
        at,
        Step {
            name: name.into(),
            actor: if who.trim().is_empty() {
                "human".into()
            } else {
                who.trim().into()
            },
            ..Step::default()
        },
    );
    Ok(format!("Added the step {name} to {workflow}."))
}

pub fn remove_step(st: &mut State, workflow: &str, step: &str) -> Result<String> {
    let w = workflow_mut(st, workflow)?;
    let before = w.steps.len();
    w.steps.retain(|s| s.name != step);
    if w.steps.len() == before {
        return refuse(&format!("workflow {workflow} has no step {step}"));
    }
    st.kit
        .retain(|k| !(k.workflow == workflow && k.step == step));
    Ok(format!("Removed the step {step}."))
}

pub fn add_routing(
    st: &mut State,
    kind: &str,
    version: u32,
    operations: Vec<Operation>,
) -> Result<String> {
    named(kind)?;
    st.config.routings.push(Routing {
        kind: kind.into(),
        version,
        operations,
    });
    Ok(format!("Added the routing for {kind}."))
}

pub fn set_send_back(
    st: &mut State,
    kind: &str,
    version: u32,
    station: &str,
    outcome: &str,
    goes_to: &str,
) -> Result<String> {
    let Some(r) = st
        .config
        .routings
        .iter_mut()
        .find(|r| r.kind == kind && r.version == version)
    else {
        return refuse(&format!("there is no routing for {kind} version {version}"));
    };
    let Some(op) = r.operations.iter_mut().find(|o| o.at == station) else {
        return refuse(&format!("{kind} has nothing done at {station}"));
    };
    op.on.insert(outcome.into(), goes_to.into());
    Ok(format!(
        "At {station}, {outcome} work goes back to {goes_to}."
    ))
}

pub fn set_step_send_back(
    st: &mut State,
    workflow: &str,
    step: &str,
    outcome: &str,
    goes_to: &str,
) -> Result<String> {
    let w = workflow_mut(st, workflow)?;
    let Some(s) = w.steps.iter_mut().find(|s| s.name == step) else {
        return refuse(&format!("workflow {workflow} has no step {step}"));
    };
    s.on.insert(outcome.into(), goes_to.into());
    Ok(format!("At {step}, {outcome} work goes back to {goes_to}."))
}

pub fn set_hold(st: &mut State, worker: Option<String>, run: Option<String>) -> Result<String> {
    st.config.hold = Hold { worker, run };
    Ok("The hold is set.".into())
}

pub fn set_told(st: &mut State, workflow: &str, step: &str, text: &str) -> Result<String> {
    step_actor(st, workflow, step)?;
    kit_mut(st, workflow, step).told = text.into();
    Ok(format!("{step} is told: {text}"))
}

pub fn set_kit(
    st: &mut State,
    workflow: &str,
    step: &str,
    skills: Vec<String>,
    mcp_servers: Vec<String>,
    plugins: Vec<String>,
) -> Result<String> {
    if step_actor(st, workflow, step)? != Actor::Agent {
        return refuse(&format!(
            "{step} is not done by an agent, so it gets no skills, MCP servers or plugins"
        ));
    }
    let k = kit_mut(st, workflow, step);
    k.skills = skills;
    k.mcp_servers = mcp_servers;
    k.plugins = plugins;
    Ok(format!("The agent at {step} now gets what you said."))
}

pub fn focus_line(st: &mut State, name: &str) -> Result<String> {
    if !st.config.lines.iter().any(|l| l.name == name) {
        return refuse(&format!("there is no line {name}"));
    }
    st.focus = Some(name.into());
    Ok(format!("Showing the line {name}."))
}

/// What is there now, as words, for Claude to read back.
pub fn describe(st: &State) -> String {
    if st.config.lines.is_empty() {
        return "No line yet.".into();
    }
    let mut out = String::new();
    for l in &st.config.lines {
        let names: Vec<&str> = l.stations.iter().map(|s| s.name.as_str()).collect();
        out.push_str(&format!("Line {}: {}\n", l.name, names.join(", ")));
    }
    out
}
