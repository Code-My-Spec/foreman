//! The screen: one page, drawn on the server, that loads nothing from outside
//! and has no button, field, link or script. It is a board for looking only;
//! every change is said to Claude. It asks the browser to look again every few
//! seconds, so work is seen to move.
use axum::{
    http::{header, StatusCode},
    response::{Html, IntoResponse},
};
use dioxus::prelude::*;

use super::{
    desk,
    view::{self, Card, Column, FactoryView, Hold, Mood, Screen},
    Result,
};

const STYLE: &str = "\
:root { color-scheme: light dark; --bg: #f5f6f8; --surface: #ffffff; --border: #d9dce2; --text: #15181d; \
  --muted: #5f6673; --arc: #7b8290; --band: #e7edf7; --band-ink: #2a3b58; \
  --working: #2563eb; --working-ink: #1d4ed8; --waiting: #d97706; --waiting-tint: #fff3d6; --waiting-ink: #7c2d12; \
  --waiting-glow: rgba(217, 119, 6, 0.35); --done: #15803d; --done-tint: #e2f1e7; --done-ink: #14532d; \
  --hold: #b91c1c; --hold-tint: #fce8e8; --hold-ink: #7f1d1d; } \
@media (prefers-color-scheme: dark) { :root { --bg: #0b0d12; --surface: #15181f; --border: #2c313b; --text: #e6e8ec; \
  --muted: #a3a9b5; --arc: #8b93a1; --band: #1a2436; --band-ink: #adc3e8; \
  --working: #60a5fa; --working-ink: #93c5fd; --waiting: #fbbf24; --waiting-tint: #2f2410; --waiting-ink: #fde68a; \
  --waiting-glow: rgba(251, 191, 36, 0.35); --done: #4ade80; --done-tint: #15291c; --done-ink: #86efac; \
  --hold: #f87171; --hold-tint: #2b1414; --hold-ink: #fecaca; } } \
* { box-sizing: border-box; } \
html, body { margin: 0; background: var(--bg); color: var(--text); \
  font: 13px/1.45 system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; } \
body { padding: 1rem 1.25rem 2rem; } \
h1 { font-size: 15px; font-weight: 600; margin: 0 0 0.75rem; letter-spacing: 0.03em; } \
p { margin: 0.25rem 0; } \
.scroll { overflow-x: auto; padding-bottom: 0.5rem; } \
.board { display: grid; column-gap: 0; row-gap: 0; } \
.band { margin: 0 0.25rem; padding: 0.25rem 0.5rem; text-align: center; font-size: 11px; font-weight: 600; \
  letter-spacing: 0.12em; text-transform: uppercase; background: var(--band); color: var(--band-ink); \
  border-radius: 6px 6px 2px 2px; } \
.rail { position: relative; height: 1.75rem; display: flex; align-items: center; justify-content: center; } \
.rail::before { content: ''; position: absolute; left: 0; right: 0; top: 50%; height: 2px; background: var(--border); } \
.rail.first::before { left: 50%; } .rail.last::before { right: 50%; } .rail.first.last::before { display: none; } \
.dot { position: relative; width: 12px; height: 12px; border-radius: 50%; background: var(--surface); \
  border: 2px solid var(--arc); } \
.dot.hot { background: var(--waiting); border-color: var(--waiting); animation: pulse 2s ease-in-out infinite; } \
@keyframes pulse { 50% { box-shadow: 0 0 0 5px var(--waiting-glow); } } \
@media (prefers-reduced-motion: reduce) { .dot.hot { animation: none; } } \
.back { display: flex; align-items: flex-end; justify-content: center; border: 1px solid var(--arc); \
  border-top: 0; border-radius: 0 0 0.6rem 0.6rem; } \
.back-word { padding: 0 0.35rem; font-size: 11px; line-height: 1.2; color: var(--muted); background: var(--bg); } \
.head { padding: 0.2rem 0.5rem 0.25rem; text-align: center; } \
.station { font-size: 13px; font-weight: 600; } \
.who { font-size: 11px; color: var(--muted); } \
.fold { font-size: 11px; color: var(--muted); } \
.fold summary { cursor: pointer; } \
.steps { margin-top: 0.3rem; font-size: 11px; color: var(--muted); } \
.col { display: flex; flex-direction: column; gap: 0.5rem; padding: 0.25rem 0.4rem 0.5rem; min-width: 0; } \
.card { position: relative; background: var(--surface); border: 1px solid var(--border); border-radius: 6px; \
  padding: 0.5rem 0.6rem 0.5rem 0.8rem; overflow-wrap: anywhere; } \
.card::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 3px; border-radius: 6px 0 0 6px; \
  background: var(--border); } \
.card.working::before { background: var(--working); } \
.card.waiting { background: var(--waiting-tint); border-color: var(--waiting); box-shadow: 0 0 0 1px var(--waiting), 0 0 16px var(--waiting-glow); } \
.card.waiting::before { background: var(--waiting); width: 5px; } \
.card.done { background: var(--done-tint); border-color: var(--done); } \
.card.done::before { background: var(--done); } \
.card.stopped { background: var(--hold-tint); border-color: var(--hold); } \
.card.stopped::before { background: var(--hold); } \
.c-top { display: flex; justify-content: space-between; gap: 0.5rem; align-items: baseline; } \
.c-name { font-weight: 600; } \
.c-kind { font-size: 10px; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); } \
.c-state { margin-top: 0.3rem; font-size: 11px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; } \
.working .c-state { color: var(--working-ink); } \
.waiting .c-state { color: var(--waiting-ink); font-size: 12px; } \
.done .c-state { color: var(--done-ink); } \
.stopped .c-state { color: var(--hold-ink); font-weight: 500; text-transform: none; letter-spacing: 0; } \
.col.compact { gap: 0.2rem; } \
.card.compact { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; \
  padding: 0.1rem 0.5rem 0.1rem 0.7rem; line-height: 1.2; white-space: nowrap; overflow: hidden; } \
.card.compact::before { width: 3px; } \
.card.waiting.compact { box-shadow: none; } \
.card.compact .c-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; } \
.card.compact .c-state, .card.waiting.compact .c-state { margin-top: 0; font-size: 11px; flex: none; } \
.more { font-size: 11px; color: var(--muted); padding: 0 0.25rem; } \
.hold { margin-top: 1rem; padding: 0.6rem 0.75rem 0.75rem; border: 1px dashed var(--hold); border-radius: 8px; } \
.hold-head { display: flex; gap: 0.75rem; align-items: baseline; margin-bottom: 0.5rem; } \
.hold-name { font-size: 11px; font-weight: 600; letter-spacing: 0.12em; text-transform: uppercase; color: var(--hold-ink); } \
.stopped-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr)); gap: 0.5rem; }";

/// The page for what is kept now.
pub async fn html() -> Result<String> {
    let mut screen = Screen::default();
    if let Some(snap) = desk::snapshot().await {
        screen.factory = Some(view::factory(&snap.opened, &snap.travelers));
    }
    Ok(render(&screen))
}

/// `GET /screen`.
pub async fn screen() -> impl IntoResponse {
    match html().await {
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
                meta { name: "viewport", content: "width=device-width, initial-scale=1" }
                meta { http_equiv: "refresh", content: "4" }
                title { "Foreman" }
                style { "{STYLE}" }
            }
            body {
                h1 { "Foreman" }
                if let Some(factory) = &screen.factory {
                    Board { factory: factory.clone() }
                } else {
                    p { "No factory is open. Ask Claude to open a factory folder." }
                }
            }
        }
    }
}

fn mood_class(mood: Mood) -> &'static str {
    match mood {
        Mood::Queued => "queued",
        Mood::Working => "working",
        Mood::Waiting => "waiting",
        Mood::Done => "done",
    }
}

#[component]
fn Board(factory: FactoryView) -> Element {
    let n = factory.columns.len().max(1);
    let lanes = factory.back_lanes;
    let head_row = 3 + lanes;
    let card_row = head_row + 1;
    let lane_rows = if lanes > 0 {
        format!("repeat({lanes}, 1rem) ")
    } else {
        String::new()
    };
    let grid = format!(
        "grid-template-columns: repeat({n}, minmax(7rem, 1fr)); grid-template-rows: auto auto {lane_rows}auto 1fr;"
    );
    rsx! {
        div { class: "scroll",
            div { class: "board", style: "{grid}",
                for band in factory.bands.iter() {
                    div {
                        class: "band",
                        style: "grid-column: {band.from + 1} / span {band.span}; grid-row: 1",
                        "{band.name}"
                    }
                }
                for (i, column) in factory.columns.iter().enumerate() {
                    Rail { index: i, column: column.clone(), first: factory.bands.iter().any(|b| b.from == i),
                        last: factory.bands.iter().any(|b| b.from + b.span == i + 1) }
                }
                for back in factory.backs.iter() {
                    div {
                        class: "back",
                        style: "grid-column: {back.to + 1} / span {back.from - back.to + 1}; grid-row: 3 / {4 + back.lane}; margin: 0 calc(50% / {back.from - back.to + 1})",
                        span { class: "back-word", "{back.word}" }
                    }
                }
                for (i, column) in factory.columns.iter().enumerate() {
                    div { class: "head", style: "grid-column: {i + 1}; grid-row: {head_row}",
                        div { class: "station", "{column.station}" }
                        if let Some(who) = &column.who {
                            div { class: "who", "{who}" }
                        }
                    }
                    div {
                        class: if column.compact { "col compact" } else { "col" },
                        style: "grid-column: {i + 1}; grid-row: {card_row}",
                        for card in column.cards.iter() {
                            CardView { card: card.clone(), compact: column.compact }
                        }
                        if column.more_done > 0 {
                            div { class: "more", "{column.more_done} more done" }
                        }
                        if !column.steps.is_empty() {
                            details { class: "fold",
                                summary { "steps {column.steps.len()}" }
                                for step in column.steps.iter() {
                                    div { class: "steps", "{step}" }
                                }
                            }
                        }
                    }
                }
            }
        }
        HoldPanel { hold: factory.hold.clone() }
    }
}

#[component]
fn Rail(index: usize, column: Column, first: bool, last: bool) -> Element {
    let hot = column.cards.iter().any(|c| c.mood == Mood::Waiting);
    let rail = format!(
        "rail{}{}",
        if first { " first" } else { "" },
        if last { " last" } else { "" }
    );
    let dot = if hot { "dot hot" } else { "dot" };
    rsx! {
        div { class: "{rail}", style: "grid-column: {index + 1}; grid-row: 2",
            span { class: "{dot}" }
        }
    }
}

#[component]
fn CardView(card: Card, compact: bool) -> Element {
    let class = format!("card {}", mood_class(card.mood));
    if compact {
        let class = format!("{class} compact");
        return rsx! {
            div { class: "{class}",
                span { class: "c-name", "{card.name}" }
                " "
                span { class: "c-state", "{card.words}" }
                " "
            }
        };
    }
    rsx! {
        div { class: "{class}",
            span { class: "c-name", "{card.name}" }
            " "
            span { class: "c-kind", "{card.kind}" }
            " "
            div { class: "c-state", "{card.words}" }
            " "
        }
    }
}

#[component]
fn HoldPanel(hold: Hold) -> Element {
    rsx! {
        section { class: "hold",
            div { class: "hold-head",
                span { class: "hold-name", "hold" }
                if let Some(who) = &hold.who {
                    span { class: "who", "{who}" }
                }
            }
            div { class: "stopped-list",
                for s in hold.stopped.iter() {
                    div { class: "card stopped",
                        div { class: "c-top",
                            span { class: "c-name", "{s.name}" }
                            span { class: "c-kind", "{s.kind}" }
                        }
                        div { class: "c-state", "{s.why}" }
                        " "
                    }
                }
            }
        }
    }
}
