//! Where a journey's walk stands after each of its stages, made through the
//! app's own functions, so a stage's test starts there instead of walking
//! every stage before it (`common::walk`, `browser/world.ts`).
//!
//! Only in a debug build.
use std::collections::BTreeMap;

use axum::{extract::Path, http::StatusCode, Extension, Json};
use sqlx::SqlitePool;

use super::{refuse, Result};

/// Where a walk stands after a stage.
#[derive(Debug, Default, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Start {
    /// The addresses the walk had kept, under the names its stages use.
    pub links: BTreeMap<String, String>,
}

/// The state `journey`'s walk leaves after `stage`. A journey is an arm here
/// and a function below, which makes its stages in order and stops after
/// the one asked for.
pub async fn after(_db: &SqlitePool, journey: &str, _stage: &str) -> Result<Start> {
    refuse(&format!("no givens for the journey {journey}"))
}

/// `POST /dev/given/{journey}/{stage}`: makes the state, and answers where
/// the walk stands.
pub async fn given(
    Path((journey, stage)): Path<(String, String)>,
    Extension(db): Extension<SqlitePool>,
) -> std::result::Result<Json<Start>, (StatusCode, String)> {
    after(&db, &journey, &stage)
        .await
        .map(Json)
        .map_err(|e| (StatusCode::UNPROCESSABLE_ENTITY, e.to_string()))
}
