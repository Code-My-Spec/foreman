//! A factory folder, read and never written: its `factory.json` (the factory's
//! own config and the program that does each step), how many hands each worker
//! has (from the folder's own `up`), and what each step is told and given.
use std::path::{Path, PathBuf};

use factory::Config;
use serde_json::Value;

use super::{refuse, store::Kit, Result};

/// What opening a folder found.
#[derive(Clone, Debug)]
pub struct Opened {
    pub path: PathBuf,
    pub config: Config,
    /// The folder's own step program, as `hooks.perform` says it.
    pub perform: Vec<String>,
    /// How many hands each worker has.
    pub free: Vec<(String, usize)>,
    pub kit: Vec<Kit>,
}

/// Reads the folder at `path`. Refuses, saying why, one that is not there, has
/// no `factory.json`, whose config the factory refuses, or that names no step
/// program. Writes nothing.
pub fn open(path: &str) -> Result<Opened> {
    let dir = Path::new(path.trim());
    if path.trim().is_empty() || !dir.is_dir() {
        return refuse(&format!("there is no folder {path}"));
    }
    let file = dir.join("factory.json");
    let Ok(text) = std::fs::read_to_string(&file) else {
        return refuse(&format!(
            "{} has no factory.json: it is not a factory folder",
            dir.display()
        ));
    };
    let json: Value = match serde_json::from_str(&text) {
        Ok(v) => v,
        Err(e) => return refuse(&format!("factory.json does not read: {e}")),
    };
    let config: Config = match serde_json::from_value(json.clone()) {
        Ok(c) => c,
        Err(e) => return refuse(&format!("factory.json does not read: {e}")),
    };
    if let Err(why) = config.validate() {
        return refuse(&format!("factory.json is not a factory: {why}"));
    }
    let perform: Vec<String> = json
        .pointer("/hooks/perform")
        .and_then(Value::as_array)
        .map(|a| {
            a.iter()
                .filter_map(Value::as_str)
                .map(str::to_string)
                .collect()
        })
        .unwrap_or_default();
    if perform.is_empty() {
        return refuse(
            "factory.json has no hooks.perform: there is no program to do its steps, so nothing a line can do",
        );
    }
    let free = free_hands(dir, &config);
    let kit = kit(dir, &config);
    Ok(Opened {
        path: dir.to_path_buf(),
        config,
        perform,
        free,
        kit,
    })
}

/// `--free name=n` as the folder's `up` says them, else one of each worker.
fn free_hands(dir: &Path, config: &Config) -> Vec<(String, usize)> {
    let mut said: Vec<(String, usize)> = vec![];
    if let Ok(up) = std::fs::read_to_string(dir.join("up")) {
        for word in up.split_whitespace() {
            let word = word.trim_matches(|c| c == '"' || c == '\'' || c == '\\');
            if let Some((name, n)) = word.split_once('=') {
                if config.workers.iter().any(|w| w.name == name) {
                    if let Ok(n) = n.parse::<usize>() {
                        said.push((name.to_string(), n));
                    }
                }
            }
        }
    }
    if said.is_empty() {
        said = config.workers.iter().map(|w| (w.name.clone(), 1)).collect();
    }
    said
}

/// What each step is told and given: `foreman-kit.json` if the folder has it,
/// else what the folder's `plugin/prompts/<step>.md` says a step is told.
fn kit(dir: &Path, config: &Config) -> Vec<Kit> {
    if let Ok(text) = std::fs::read_to_string(dir.join("foreman-kit.json")) {
        if let Ok(Value::Array(items)) = serde_json::from_str::<Value>(&text) {
            let said = |o: &Value, k: &str| {
                o.get(k)
                    .and_then(Value::as_str)
                    .unwrap_or_default()
                    .to_string()
            };
            let list = |o: &Value, k: &str| -> Vec<String> {
                o.get(k)
                    .and_then(Value::as_array)
                    .map(|a| {
                        a.iter()
                            .filter_map(Value::as_str)
                            .map(str::to_string)
                            .collect()
                    })
                    .unwrap_or_default()
            };
            return items
                .iter()
                .map(|o| Kit {
                    workflow: said(o, "workflow"),
                    step: said(o, "step"),
                    told: said(o, "told"),
                    skills: list(o, "skills"),
                    mcp_servers: list(o, "mcp_servers"),
                    plugins: list(o, "plugins"),
                })
                .collect();
        }
    }
    let mut kit = vec![];
    for w in &config.workflows {
        for s in &w.steps {
            let prompt = dir.join("plugin/prompts").join(format!("{}.md", s.name));
            if let Ok(told) = std::fs::read_to_string(prompt) {
                kit.push(Kit {
                    workflow: w.name.clone(),
                    step: s.name.clone(),
                    told: told.trim().chars().take(400).collect(),
                    ..Kit::default()
                });
            }
        }
    }
    kit
}
