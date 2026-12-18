//! Claude's tools: `POST /mcp`, JSON-RPC as the Model Context Protocol has it.
//! Every change to the line is made here, through `book`; the screen only
//! looks.
use axum::{
    http::StatusCode,
    response::{IntoResponse, Response},
    Extension, Json,
};
use factory::Operation;
use serde_json::{json, Value};
use sqlx::SqlitePool;
use tokio::sync::Mutex;

use super::{book, desk, pages, store, Error, Result};

/// The tools that change a line told in chat: an opened factory's line is its folder's.
const LINE_TOOLS: &[&str] = &[
    "add_line",
    "remove_line",
    "add_worker",
    "add_station",
    "remove_station",
    "move_station",
    "set_station_worker",
    "add_workflow",
    "add_step",
    "remove_step",
    "add_routing",
    "set_send_back",
    "set_step_send_back",
    "set_hold",
    "set_told",
    "set_kit",
    "show_line",
    "show_factory",
];

const SCREEN: &str = "ui://foreman/screen";

/// One tool at a time: each loads, changes and saves what is kept.
static ONE_AT_A_TIME: Mutex<()> = Mutex::const_new(());

pub async fn handle(Extension(db): Extension<SqlitePool>, Json(req): Json<Value>) -> Response {
    let Some(id) = req.get("id").cloned() else {
        // A notification: nothing to answer.
        return StatusCode::ACCEPTED.into_response();
    };
    let method = req
        .get("method")
        .and_then(Value::as_str)
        .unwrap_or_default();
    let params = req.get("params").cloned().unwrap_or(Value::Null);
    let answer: std::result::Result<Value, Value> = match method {
        "initialize" => Ok(json!({
            "protocolVersion": "2025-06-18",
            "capabilities": { "tools": {}, "resources": {} },
            "serverInfo": { "name": "foreman", "version": env!("CARGO_PKG_VERSION") },
        })),
        "ping" => Ok(json!({})),
        "tools/list" => Ok(json!({ "tools": tools() })),
        "tools/call" => Ok(call(&db, &params).await),
        "resources/list" => Ok(json!({ "resources": [{
            "uri": SCREEN,
            "name": "The line",
            "mimeType": "text/html",
        }] })),
        "resources/read" => read(&db, &params).await,
        other => Err(json!({ "code": -32601, "message": format!("no method {other}") })),
    };
    let body = match answer {
        Ok(result) => json!({ "jsonrpc": "2.0", "id": id, "result": result }),
        Err(error) => json!({ "jsonrpc": "2.0", "id": id, "error": error }),
    };
    Json(body).into_response()
}

async fn read(db: &SqlitePool, params: &Value) -> std::result::Result<Value, Value> {
    if params.get("uri").and_then(Value::as_str) != Some(SCREEN) {
        return Err(json!({ "code": -32002, "message": "there is no such resource" }));
    }
    match pages::html(db).await {
        Ok(text) => {
            Ok(json!({ "contents": [{ "uri": SCREEN, "mimeType": "text/html", "text": text }] }))
        }
        Err(e) => {
            dioxus::logger::tracing::error!("{e}");
            Err(json!({ "code": -32603, "message": "the screen could not be drawn" }))
        }
    }
}

async fn call(db: &SqlitePool, params: &Value) -> Value {
    let name = params
        .get("name")
        .and_then(Value::as_str)
        .unwrap_or_default();
    let args = params
        .get("arguments")
        .cloned()
        .unwrap_or_else(|| json!({}));
    let _one = ONE_AT_A_TIME.lock().await;
    let (text, is_error) = match run(db, name, &Args(&args)).await {
        Ok(said) => (said, false),
        Err(Error::Refused(why)) => (why, true),
        Err(other) => {
            dioxus::logger::tracing::error!("{other}");
            ("something went wrong".to_string(), true)
        }
    };
    json!({ "content": [{ "type": "text", "text": text }], "isError": is_error })
}

struct Args<'a>(&'a Value);

impl Args<'_> {
    fn maybe(&self, key: &str) -> Option<String> {
        self.0.get(key).and_then(Value::as_str).map(str::to_string)
    }
    fn text(&self, key: &str) -> Result<String> {
        match self.maybe(key) {
            Some(v) => Ok(v),
            None => super::refuse(&format!("{key} is missing")),
        }
    }
    fn flag(&self, key: &str) -> bool {
        self.0.get(key).and_then(Value::as_bool).unwrap_or(false)
    }
    fn number(&self, key: &str) -> Option<usize> {
        self.0
            .get(key)
            .and_then(Value::as_u64)
            .and_then(|n| usize::try_from(n).ok())
    }
    fn version(&self) -> u32 {
        self.number("version")
            .and_then(|n| u32::try_from(n).ok())
            .unwrap_or(1)
    }
    fn strings(&self, key: &str) -> Vec<String> {
        self.0
            .get(key)
            .and_then(Value::as_array)
            .map(|a| {
                a.iter()
                    .filter_map(Value::as_str)
                    .map(str::to_string)
                    .collect()
            })
            .unwrap_or_default()
    }
    fn operations(&self) -> Vec<Operation> {
        let text = |o: &Value, k: &str| o.get(k).and_then(Value::as_str).map(str::to_string);
        self.0
            .get("operations")
            .and_then(Value::as_array)
            .map(|ops| {
                ops.iter()
                    .map(|o| Operation {
                        at: text(o, "at").unwrap_or_default(),
                        run: text(o, "run"),
                        on: o
                            .get("on")
                            .and_then(Value::as_object)
                            .map(|m| {
                                m.iter()
                                    .filter_map(|(k, v)| {
                                        v.as_str().map(|v| (k.clone(), v.to_string()))
                                    })
                                    .collect()
                            })
                            .unwrap_or_default(),
                        ..Operation::default()
                    })
                    .collect()
            })
            .unwrap_or_default()
    }
}

async fn run(db: &SqlitePool, tool: &str, a: &Args<'_>) -> Result<String> {
    if desk::is_open() && LINE_TOOLS.contains(&tool) {
        return super::refuse("this factory's line is its folder's: change it there");
    }
    match tool {
        "open_folder" => desk::open_folder(db, &a.text("path")?).await,
        "order_work" => {
            let kind = a.maybe("kind").unwrap_or_default();
            let name = a.maybe("name").unwrap_or_default();
            desk::order(&kind, &name, &a.maybe("about").unwrap_or_default()).await
        }
        "waiting" => desk::waiting().await,
        "show_work" => desk::show_work(&a.text("name")?).await,
        "answer" => {
            let name = a.text("name")?;
            let outcome = a.maybe("outcome").unwrap_or_else(|| "done".to_string());
            desk::answer(&name, &outcome, &a.maybe("note").unwrap_or_default()).await
        }
        "yes" => {
            desk::answer(
                &a.text("name")?,
                "done",
                &a.maybe("note").unwrap_or_default(),
            )
            .await
        }
        "no" => {
            let name = a.text("name")?;
            let why = a.maybe("why").unwrap_or_default();
            if why.trim().is_empty() {
                return super::refuse("say why: a no needs a reason");
            }
            desk::answer(&name, "rejected", &why).await
        }
        "retry" => desk::at_hold(&a.text("name")?, true, &a.maybe("why").unwrap_or_default()).await,
        "pass" => desk::at_hold(&a.text("name")?, false, "").await,
        "add_line" => {
            let name = a.text("name")?;
            book::edit(db, |s| book::add_line(s, &name)).await
        }
        "remove_line" => {
            let name = a.text("name")?;
            book::edit(db, |s| book::remove_line(s, &name)).await
        }
        "add_worker" => {
            let name = a.text("name")?;
            let person = a.flag("person");
            book::edit(db, |s| book::add_worker(s, &name, person)).await
        }
        "add_station" => {
            let (line, name, worker) = (a.text("line")?, a.text("name")?, a.text("worker")?);
            let position = a.number("position");
            book::edit(db, |s| {
                book::add_station(s, &line, &name, &worker, position)
            })
            .await
        }
        "remove_station" => {
            let (line, name) = (a.text("line")?, a.text("name")?);
            book::edit(db, |s| book::remove_station(s, &line, &name)).await
        }
        "move_station" => {
            let (line, name) = (a.text("line")?, a.text("name")?);
            let Some(position) = a.number("position") else {
                return super::refuse("position is missing");
            };
            book::edit(db, |s| book::move_station(s, &line, &name, position)).await
        }
        "set_station_worker" => {
            let (line, station, worker) = (a.text("line")?, a.text("station")?, a.text("worker")?);
            book::edit(db, |s| {
                book::set_station_worker(s, &line, &station, &worker)
            })
            .await
        }
        "add_workflow" => {
            let name = a.text("name")?;
            book::edit(db, |s| book::add_workflow(s, &name)).await
        }
        "add_step" => {
            let (workflow, name, actor) = (a.text("workflow")?, a.text("name")?, a.text("actor")?);
            let position = a.number("position");
            book::edit(db, |s| {
                book::add_step(s, &workflow, &name, &actor, position)
            })
            .await
        }
        "remove_step" => {
            let (workflow, step) = (a.text("workflow")?, a.text("step")?);
            book::edit(db, |s| book::remove_step(s, &workflow, &step)).await
        }
        "add_routing" => {
            let kind = a.text("kind")?;
            let (version, operations) = (a.version(), a.operations());
            book::edit(db, |s| book::add_routing(s, &kind, version, operations)).await
        }
        "set_send_back" => {
            let (kind, station) = (a.text("kind")?, a.text("station")?);
            let (outcome, to) = (a.text("outcome")?, a.text("goes_to")?);
            let version = a.version();
            book::edit(db, |s| {
                book::set_send_back(s, &kind, version, &station, &outcome, &to)
            })
            .await
        }
        "set_step_send_back" => {
            let (workflow, step) = (a.text("workflow")?, a.text("step")?);
            let (outcome, to) = (a.text("outcome")?, a.text("goes_to")?);
            book::edit(db, |s| {
                book::set_step_send_back(s, &workflow, &step, &outcome, &to)
            })
            .await
        }
        "set_hold" => {
            let (worker, run) = (a.maybe("worker"), a.maybe("run"));
            book::edit(db, |s| book::set_hold(s, worker, run)).await
        }
        "set_told" => {
            let (workflow, step, text) = (a.text("workflow")?, a.text("step")?, a.text("text")?);
            book::edit(db, |s| book::set_told(s, &workflow, &step, &text)).await
        }
        "set_kit" => {
            let (workflow, step) = (a.text("workflow")?, a.text("step")?);
            let (skills, mcp, plugins) = (
                a.strings("skills"),
                a.strings("mcp_servers"),
                a.strings("plugins"),
            );
            book::edit(db, |s| {
                book::set_kit(s, &workflow, &step, skills, mcp, plugins)
            })
            .await
        }
        "show_line" => {
            let name = a.text("name")?;
            book::edit(db, |s| book::focus_line(s, &name)).await
        }
        "show_factory" => Ok(book::describe(&store::load(db).await?)),
        other => super::refuse(&format!("there is no tool {other}")),
    }
}

/// One tool's definition. A field ending in `?` is optional.
fn tool(name: &str, about: &str, fields: &[(&str, &str)]) -> Value {
    let mut properties = serde_json::Map::new();
    let mut required = vec![];
    for (field, kind) in fields {
        let (field, optional) = field
            .strip_suffix('?')
            .map_or((*field, false), |f| (f, true));
        let schema = match *kind {
            "strings" => json!({ "type": "array", "items": { "type": "string" } }),
            "operations" => json!({ "type": "array", "items": { "type": "object" } }),
            other => json!({ "type": other }),
        };
        properties.insert(field.to_string(), schema);
        if !optional {
            required.push(field.to_string());
        }
    }
    json!({
        "name": name,
        "description": about,
        "inputSchema": { "type": "object", "properties": properties, "required": required },
    })
}

fn tools() -> Vec<Value> {
    vec![
        tool("open_folder", "Open the folder a factory is in and run it as it is: its factory.json, and its own program that does each step.", &[("path", "string")]),
        tool("order_work", "Order a piece of work: its kind, a short name and what it is about. It starts at the first station of its kind's route.", &[("kind", "string"), ("name", "string"), ("about?", "string")]),
        tool("waiting", "What is waiting on the owner now, and what each wants.", &[]),
        tool("show_work", "Everything that has happened to a piece of work.", &[("name", "string")]),
        tool("answer", "The owner's answer to the step a work waits at: done, or the line's own word, with a note.", &[("name", "string"), ("outcome?", "string"), ("note?", "string")]),
        tool("yes", "The owner says yes to the step a work waits at.", &[("name", "string"), ("note?", "string")]),
        tool("no", "The owner says no, with a reason, to the step a work waits at.", &[("name", "string"), ("why", "string")]),
        tool("retry", "Send a work stopped at the hold back where it was.", &[("name", "string"), ("why?", "string")]),
        tool("pass", "Send a work stopped at the hold on to the next station.", &[("name", "string")]),
        tool("add_line", "Add a line: one kind of the owner's work. It becomes the one shown.", &[("name", "string")]),
        tool("remove_line", "Remove a line.", &[("name", "string")]),
        tool("add_worker", "Add a worker: a person or not.", &[("name", "string"), ("person?", "boolean")]),
        tool("add_station", "Add a station to a line, done by a worker. Positions count from 1.", &[("line", "string"), ("name", "string"), ("worker", "string"), ("position?", "integer")]),
        tool("remove_station", "Remove a station from a line.", &[("line", "string"), ("name", "string")]),
        tool("move_station", "Move a station to a place in its line, counting from 1.", &[("line", "string"), ("name", "string"), ("position", "integer")]),
        tool("set_station_worker", "Say who does a station.", &[("line", "string"), ("station", "string"), ("worker", "string")]),
        tool("add_workflow", "Add a workflow: the steps done at a station.", &[("name", "string")]),
        tool("add_step", "Add a step to a workflow. The actor is agent, script, or a person's name.", &[("workflow", "string"), ("name", "string"), ("actor", "string"), ("position?", "integer")]),
        tool("remove_step", "Remove a step from a workflow.", &[("workflow", "string"), ("step", "string")]),
        tool("add_routing", "Say which workflow runs at which station for one kind of work.", &[("kind", "string"), ("version", "integer"), ("operations", "operations")]),
        tool("set_send_back", "Say that at a station an outcome sends work back to an earlier station.", &[("kind", "string"), ("version?", "integer"), ("station", "string"), ("outcome", "string"), ("goes_to", "string")]),
        tool("set_step_send_back", "Say that at a step an outcome sends work back to an earlier step.", &[("workflow", "string"), ("step", "string"), ("outcome", "string"), ("goes_to", "string")]),
        tool("set_hold", "Say who works the hold and by which workflow.", &[("worker?", "string"), ("run?", "string")]),
        tool("set_told", "Say what a step is told.", &[("workflow", "string"), ("step", "string"), ("text", "string")]),
        tool("set_kit", "Say which skills, MCP servers and plugins the agent at a step gets. Refused for a step a person or a script does.", &[("workflow", "string"), ("step", "string"), ("skills?", "strings"), ("mcp_servers?", "strings"), ("plugins?", "strings")]),
        tool("show_line", "Show another line on the screen.", &[("name", "string")]),
        tool("show_factory", "Read back, in words, what is there now.", &[]),
    ]
}
