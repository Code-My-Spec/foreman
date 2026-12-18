//! Claude's tools: `POST /mcp`, JSON-RPC as the Model Context Protocol has it.
//! The chat's stand-in for a folder's `./desk`; the screen only looks.
use axum::{
    http::StatusCode,
    response::{IntoResponse, Response},
    Extension, Json,
};
use serde_json::{json, Value};
use sqlx::SqlitePool;
use tokio::sync::Mutex;

use super::{desk, pages, Error, Result};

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
        "resources/read" => read(&params).await,
        other => Err(json!({ "code": -32601, "message": format!("no method {other}") })),
    };
    let body = match answer {
        Ok(result) => json!({ "jsonrpc": "2.0", "id": id, "result": result }),
        Err(error) => json!({ "jsonrpc": "2.0", "id": id, "error": error }),
    };
    Json(body).into_response()
}

async fn read(params: &Value) -> std::result::Result<Value, Value> {
    if params.get("uri").and_then(Value::as_str) != Some(SCREEN) {
        return Err(json!({ "code": -32002, "message": "there is no such resource" }));
    }
    match pages::html().await {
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
}

async fn run(db: &SqlitePool, tool: &str, a: &Args<'_>) -> Result<String> {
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
    ]
}
