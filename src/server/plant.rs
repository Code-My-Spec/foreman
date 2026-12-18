//! The running harness of an opened folder: the factory's own program, started
//! the way the folder's `./up` starts it. It is the only thing that moves work.
//! Foreman reads its travelers and writes only an order and evidence, as the
//! folder's `./desk` does. This is the one module that talks to a process or a
//! network, and every call here blocks: callers run it on a blocking thread.
use std::{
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
    children: Vec<Child>,
}

impl Drop for Plant {
    fn drop(&mut self) {
        for child in &mut self.children {
            let _ = child.kill();
            let _ = child.wait();
        }
    }
}

/// The harness program: `HARNESS`, else where the folder's `./up` looks.
fn harness(dir: &Path) -> Result<PathBuf> {
    let program = std::env::var_os("HARNESS").map_or_else(
        || dir.join("../factory/target/release/harness"),
        PathBuf::from,
    );
    if program.is_file() {
        Ok(program)
    } else {
        refuse(&format!(
            "the factory's harness program is not at {}: set HARNESS to it, or run `just harness`",
            program.display()
        ))
    }
}

impl Plant {
    /// Starts `harness serve` and `harness work` on the folder, and waits until
    /// the first answers.
    pub fn start(opened: &Opened) -> Result<Plant> {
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
            .spawn();
        let Ok(serve) = serve else {
            return refuse("the factory's harness program could not be started");
        };
        let mut plant = Plant {
            path: dir.clone(),
            base: String::new(),
            children: vec![serve],
        };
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
            .stderr(Stdio::null());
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
