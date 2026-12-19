//! The running harness of an opened folder: the factory's own program, started
//! the way the folder's `./up` starts it. It is the only thing that moves work.
//! Foreman reads its travelers and writes only an order and evidence, as the
//! folder's `./desk` does. This is the one module that talks to a process or a
//! network, and every call here blocks: callers run it on a blocking thread.
use std::{
    os::unix::process::CommandExt,
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    time::{Duration, Instant},
};

use factory::{Evidence, Traveler};
use serde_json::{json, Value};

use super::{folder::Opened, refuse, Result};

pub struct Plant {
    pub path: PathBuf,
    base: String,
    /// What Foreman started: empty for a factory it found already running, so
    /// that dropping one stops nothing.
    children: Vec<Child>,
    /// Waits until Foreman is gone however it went, then stops `children`.
    watcher: Option<Child>,
}

impl Drop for Plant {
    fn drop(&mut self) {
        // First, so it never signals a group that was stopped in order.
        if let Some(watcher) = &mut self.watcher {
            let _ = watcher.kill();
            let _ = watcher.wait();
        }
        for child in &mut self.children {
            let _ = child.kill();
            let _ = child.wait();
        }
    }
}

/// The harness program: `HARNESS` when it is given, else the one installed
/// beside Foreman, else the one on the `PATH`, else where the folder's `./up`
/// looks.
fn harness(dir: &Path) -> Result<PathBuf> {
    if let Some(given) = std::env::var_os("HARNESS") {
        let program = PathBuf::from(given);
        return if program.is_file() {
            Ok(program)
        } else {
            refuse(&format!(
                "the harness program HARNESS names is not at {}",
                program.display()
            ))
        };
    }
    let mut places: Vec<PathBuf> = vec![];
    places.extend(super::launch::beside().map(|d| d.join("harness")));
    if let Some(path) = std::env::var_os("PATH") {
        places.extend(std::env::split_paths(&path).map(|d| d.join("harness")));
    }
    places.push(dir.join("../factory/target/release/harness"));
    match places.into_iter().find(|p| p.is_file()) {
        Some(program) => Ok(program),
        None => refuse(
            "the factory's harness program is not beside Foreman, not on the PATH and not in ../factory: set HARNESS to it, or run `just harness`",
        ),
    }
}

impl Plant {
    /// A factory already running in the folder: its `plant.db.port` names a port
    /// that answers. Starts, writes and deletes nothing.
    pub fn attach(opened: &Opened) -> Option<Plant> {
        let dir = &opened.path;
        let text = std::fs::read_to_string(dir.join("plant.db.port")).ok()?;
        let port = text.trim().parse::<u16>().ok()?;
        let base = format!("http://127.0.0.1:{port}");
        let agent = ureq::AgentBuilder::new()
            .timeout(Duration::from_secs(3))
            .build();
        agent.get(&format!("{base}/travelers")).call().ok()?;
        Some(Plant {
            path: dir.clone(),
            base,
            children: vec![],
            watcher: None,
        })
    }

    /// Whether Foreman started this factory, rather than found it running.
    pub fn started(&self) -> bool {
        !self.children.is_empty()
    }

    /// A factory already running in the folder is used as it is; only when
    /// nothing answers does this start `harness serve` and `harness work` on
    /// the folder, and wait until the first answers.
    pub fn start(opened: &Opened) -> Result<Plant> {
        if let Some(running) = Self::attach(opened) {
            return Ok(running);
        }
        let dir = &opened.path;
        let program = harness(dir)?;
        let port_file = dir.join("plant.db.port");
        let _ = std::fs::remove_file(&port_file);
        let serve = Command::new(&program)
            .current_dir(dir)
            .args(["serve", "factory.json", "--db", "plant.db", "--port", "0"])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .process_group(0)
            .spawn();
        let Ok(serve) = serve else {
            return refuse("the factory's harness program could not be started");
        };
        let group = serve.id();
        let mut plant = Plant {
            path: dir.clone(),
            base: String::new(),
            children: vec![serve],
            watcher: None,
        };
        // If Foreman ends without running anything (killed, crashed), this
        // still stops the factory's programs: it waits for Foreman's pid to go.
        plant.watcher = Command::new("sh")
            .args([
                "-c",
                "while kill -0 \"$1\" 2>/dev/null; do sleep 1; done; \
                 kill -s TERM -- \"-$2\" 2>/dev/null; sleep 2; kill -s KILL -- \"-$2\" 2>/dev/null",
                "sh",
            ])
            .arg(std::process::id().to_string())
            .arg(group.to_string())
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .process_group(0)
            .spawn()
            .ok();
        let until = Instant::now() + Duration::from_secs(30);
        let port = loop {
            if let Ok(text) = std::fs::read_to_string(&port_file) {
                if let Ok(port) = text.trim().parse::<u16>() {
                    break port;
                }
            }
            if Instant::now() > until {
                return refuse("the factory did not start");
            }
            if let Some(Ok(Some(_))) = plant.children.first_mut().map(Child::try_wait) {
                return refuse("the factory stopped as it started");
            }
            std::thread::sleep(Duration::from_millis(100));
        };
        plant.base = format!("http://127.0.0.1:{port}");
        let mut work = Command::new(&program);
        work.current_dir(dir)
            .args(["work", "--url", &plant.base, "--name", "foreman"])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .process_group(i32::try_from(group).unwrap_or(0));
        for (name, n) in &opened.free {
            work.arg("--free").arg(format!("{name}={n}"));
        }
        let Ok(work) = work.spawn() else {
            return refuse("the factory's workers could not be started");
        };
        plant.children.push(work);
        plant.travelers()?;
        Ok(plant)
    }

    fn said(result: std::result::Result<ureq::Response, ureq::Error>) -> Result<Value> {
        match result {
            Ok(r) => Ok(r.into_json().unwrap_or(Value::Null)),
            Err(ureq::Error::Status(_, r)) => {
                let why = r.into_string().unwrap_or_default();
                let why = serde_json::from_str::<Value>(&why)
                    .ok()
                    .and_then(|v| v.as_str().map(str::to_string))
                    .unwrap_or(why);
                refuse(if why.is_empty() {
                    "the factory refused it"
                } else {
                    &why
                })
            }
            Err(_) => refuse("the factory is not answering"),
        }
    }

    /// Every traveler on the line.
    pub fn travelers(&self) -> Result<Vec<Traveler>> {
        let v = Self::said(ureq::get(&format!("{}/travelers", self.base)).call())?;
        Ok(serde_json::from_value(v)?)
    }

    /// Puts work on the line at `station`, with `note`.
    pub fn order(&self, kind: &str, key: &str, station: &str, note: &str) -> Result<()> {
        let mut body = json!({ "kind": kind, "key": key, "station": station });
        if !note.is_empty() {
            body["note"] = json!(note);
        }
        Self::said(ureq::post(&format!("{}/travelers", self.base)).send_json(body)).map(|_| ())
    }

    /// What a person (or the hold) has said about a work.
    pub fn evidence(&self, key: &str, evidence: &[Evidence]) -> Result<()> {
        let body = json!({ "evidence": evidence });
        Self::said(ureq::post(&format!("{}/travelers/{key}/evidence", self.base)).send_json(body))
            .map(|_| ())
    }
}
