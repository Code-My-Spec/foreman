//! The server half: the app's rules and data, a module per record, and the
//! router that carries the pages. Nothing here is compiled for the browser.
pub mod desk;
pub mod folder;
#[cfg(debug_assertions)]
pub mod givens;
pub mod health;
pub mod launch;
pub mod mcp;
pub mod pages;
pub mod plant;
pub mod store;
pub mod view;

use axum::{
    http::{HeaderName, HeaderValue},
    routing::{get, post},
    Extension, Router,
};
use sqlx::SqlitePool;
use tower_http::set_header::SetResponseHeaderLayer;

/// The migrations in `migrations/`, built into the binary.
pub static MIGRATOR: sqlx::migrate::Migrator = sqlx::migrate!();

/// Why a rule or the database said no.
#[derive(Debug, thiserror::Error)]
pub enum Error {
    /// A rule refused it. The text is what the person reads.
    #[error("{0}")]
    Refused(String),
    #[error(transparent)]
    Database(#[from] sqlx::Error),
    #[error(transparent)]
    Stored(#[from] serde_json::Error),
}

/// What a server function answers with: a refusal's own words as a 422, and
/// anything else logged and answered as a plain 500.
impl From<Error> for dioxus::prelude::ServerFnError {
    fn from(e: Error) -> Self {
        let (message, code) = match &e {
            Error::Refused(why) => (why.clone(), 422),
            other => {
                dioxus::logger::tracing::error!("{other}");
                ("something went wrong".to_string(), 500)
            }
        };
        dioxus::prelude::ServerFnError::ServerError {
            message,
            code,
            details: None,
        }
    }
}

pub type Result<T> = std::result::Result<T, Error>;

/// Refuses with the words the person reads.
pub fn refuse<T>(why: &str) -> Result<T> {
    Err(Error::Refused(why.to_string()))
}

/// The pool on the database `DATABASE_URL` names.
pub async fn connect() -> anyhow::Result<SqlitePool> {
    let url = std::env::var("DATABASE_URL")?;
    Ok(SqlitePool::connect(&url).await?)
}

/// The whole app on one database: the pages and their server functions, and
/// `/health`. The tests build it on a database of their own.
pub async fn router(db: SqlitePool) -> anyhow::Result<Router> {
    let mut app = dioxus::server::router(crate::ui::App)
        .route("/health", get(health::health))
        // The screen, for looking only; Claude's tools, where every change is made.
        .route("/screen", get(pages::screen))
        .route("/screen/board", get(pages::board))
        .route("/mcp", post(mcp::handle));
    // Where a journey's walk starts after a stage.
    #[cfg(debug_assertions)]
    {
        app = app.route(
            "/dev/given/{journey}/{stage}",
            axum::routing::post(givens::given),
        );
    }

    // What every answer tells the browser: take the content type as given,
    // show the app in no other site's frame, and send other sites no more
    // than this one's name.
    Ok(app
        .layer(header("x-content-type-options", "nosniff"))
        .layer(header("x-frame-options", "DENY"))
        .layer(header("referrer-policy", "strict-origin-when-cross-origin"))
        .layer(SetResponseHeaderLayer::if_not_present(
            HeaderName::from_static("content-security-policy"),
            content_from(),
        ))
        // A form or server function another site's page sends is refused
        // (403): the browser says where a request comes from. Outermost but
        // the pool, so nothing of the app runs for one.
        .layer(tower_http::csrf::CsrfLayer::new())
        .layer(Extension(db)))
}

/// Where a page may take its parts from: this app alone, shown in no other
/// site's frame, its forms sent nowhere else. Scripts written into the page
/// and made from text stay allowed: Dioxus wakes a page with both.
fn content_from() -> HeaderValue {
    // While developing, `dx` adds its own to the page: a rebuild notice in a
    // font from Google, and hot reload over a socket.
    let (font_styles, fonts, sockets) = if cfg!(debug_assertions) {
        (
            " https://fonts.googleapis.com",
            " https://fonts.gstatic.com",
            " ws: wss:",
        )
    } else {
        ("", "", "")
    };
    let policy = format!(
        "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; \
         style-src 'self' 'unsafe-inline'{font_styles}; font-src 'self'{fonts}; \
         img-src 'self' data:; connect-src 'self'{sockets}; object-src 'none'; \
         base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
    );
    HeaderValue::from_str(&policy).expect("a policy")
}

fn header(name: &'static str, value: &'static str) -> SetResponseHeaderLayer<HeaderValue> {
    SetResponseHeaderLayer::if_not_present(
        HeaderName::from_static(name),
        HeaderValue::from_static(value),
    )
}

/// When Foreman is told to stop (SIGTERM, SIGINT), stops the factory it started
/// first. An end that is not told (SIGKILL) is covered by `plant`'s watcher.
fn stop_with_signals() {
    use tokio::signal::unix::{signal, SignalKind};
    let (Ok(mut term), Ok(mut int)) = (
        signal(SignalKind::terminate()),
        signal(SignalKind::interrupt()),
    ) else {
        return;
    };
    tokio::spawn(async move {
        tokio::select! {
            _ = term.recv() => {}
            _ = int.recv() => {}
        }
        desk::close();
        launch::forget();
        std::process::exit(0);
    });
}

/// Settles what the person did not (see `launch`), migrates, opens the folder,
/// then serves on `IP` and `PORT`.
pub fn run() {
    let start = match launch::settle() {
        Ok(Some(start)) => start,
        Ok(None) => return,
        Err(why) => {
            eprintln!("foreman: {why}");
            std::process::exit(1);
        }
    };
    dioxus::serve(move || {
        let start = start.clone();
        async move {
            stop_with_signals();
            let db = connect().await?;
            MIGRATOR.run(&db).await?;
            match &start.folder {
                Some(folder) => {
                    if let Err(e) = desk::open_folder(&db, &folder.to_string_lossy()).await {
                        eprintln!("foreman: {e}");
                    }
                }
                None if start.reopen => desk::reopen(&db).await,
                None => {}
            }
            router(db).await
        }
    });
}
