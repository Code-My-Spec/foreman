//! The screen: one page, drawn on the server, that loads nothing from outside
//! and has no button, field, link or script. It is for looking only; every
//! change is said to Claude.
use axum::{
    http::{header, StatusCode},
    response::{Html, IntoResponse},
    Extension,
};
use dioxus::prelude::*;
use sqlx::SqlitePool;

use super::{
    store,
    view::{self, HoldView, Screen, StationView},
    Result,
};

const STYLE: &str = "body { font-family: sans-serif; margin: 1.5rem; color: #222; } \
    h1 { font-size: 1.6rem; } h2 { font-size: 1.3rem; } h3 { font-size: 1.1rem; margin: 0 0 0.4rem; } \
    .station { border: 1px solid #bbb; border-radius: 6px; padding: 0.75rem; margin: 0.75rem 0; } \
    .step { margin: 0.5rem 0 0 1rem; } .told { margin: 0.1rem 0; color: #555; font-size: 0.9rem; } \
    p { margin: 0.25rem 0; }";

/// The page for what is kept now.
pub async fn html(db: &SqlitePool) -> Result<String> {
    let state = store::load(db).await?;
    Ok(render(&view::screen(&state)))
}

/// `GET /screen`.
pub async fn screen(Extension(db): Extension<SqlitePool>) -> impl IntoResponse {
    match html(&db).await {
        Ok(page) => ([(header::CACHE_CONTROL, "no-store")], Html(page)).into_response(),
        Err(e) => {
            dioxus::logger::tracing::error!("{e}");
            StatusCode::INTERNAL_SERVER_ERROR.into_response()
        }
    }
}

pub fn render(screen: &Screen) -> String {
    let mut dom = VirtualDom::new_with_props(
        Page,
        PageProps {
            screen: screen.clone(),
        },
    );
    dom.rebuild_in_place();
    format!(
        "<!DOCTYPE html><html lang=\"en\">{}</html>",
        dioxus_ssr::render(&dom)
    )
}

#[component]
fn Page(screen: Screen) -> Element {
    rsx! {
        Fragment {
            head {
                meta { charset: "utf-8" }
                title { "Foreman" }
                style { "{STYLE}" }
            }
            body {
                h1 { "Foreman" }
                {match &screen.focus {
                    Some(line) => rsx! {
                        h2 { "Line: {line.name}" }
                        for station in line.stations.iter() {
                            StationCard { station: station.clone() }
                        }
                    },
                    None => rsx! {
                        p { "No line yet. Tell Claude how your work goes." }
                    },
                }}
                if !screen.others.is_empty() {
                    section {
                        h3 { "Other lines" }
                        ul {
                            for other in screen.others.iter() {
                                li { "{other}" }
                            }
                        }
                    }
                }
                HoldCard { hold: screen.hold.clone() }
            }
        }
    }
}

#[component]
fn StationCard(station: StationView) -> Element {
    let who = match &station.worker {
        Some(w) if w.human => format!("{} (human)", w.name),
        Some(w) => w.name.clone(),
        None => "nobody yet".to_string(),
    };
    rsx! {
        div { class: "station",
            h3 { "Station: {station.name}" }
            p { "Who does it: {who}" }
            for step in station.steps.iter() {
                div { class: "step",
                    p {
                        strong { "{step.name}" }
                        " - {step.kind}"
                        if let Some(person) = &step.person {
                            ", {person}"
                        }
                    }
                    if !step.told.is_empty() {
                        p { class: "told", "{step.told}" }
                    }
                    if !step.skills.is_empty() {
                        p { "Skills: {step.skills.join(\", \")}" }
                    }
                    if !step.mcp_servers.is_empty() {
                        p { "MCP servers: {step.mcp_servers.join(\", \")}" }
                    }
                    if !step.plugins.is_empty() {
                        p { "Plugins: {step.plugins.join(\", \")}" }
                    }
                    for (outcome, to) in step.goes_back.iter() {
                        p { "{step.name} goes back to {to} on {outcome}" }
                    }
                }
            }
            for back in station.send_backs.iter() {
                p { "Sent back to {back.to} on {back.outcome}" }
            }
        }
    }
}

#[component]
fn HoldCard(hold: HoldView) -> Element {
    let said = match (&hold.worker, &hold.run) {
        (None, None) => "No one works the hold yet.".to_string(),
        (w, r) => format!(
            "Who does it: {}. Runs: {}.",
            w.as_deref().unwrap_or("nobody yet"),
            r.as_deref().unwrap_or("nothing yet")
        ),
    };
    rsx! {
        section {
            h3 { "Hold" }
            p { "{said}" }
        }
    }
}
