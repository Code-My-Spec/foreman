//! `GET /health`: 200 when the database answers, 503 otherwise. A walk waits
//! on it before it starts.
use axum::{http::StatusCode, response::IntoResponse, Extension, Json};
use sqlx::SqlitePool;

pub async fn health(Extension(db): Extension<SqlitePool>) -> impl IntoResponse {
    let database = match sqlx::query("select 1").execute(&db).await {
        Ok(_) => "ok".to_string(),
        Err(e) => e.to_string(),
    };
    let healthy = database == "ok";
    let status = if healthy {
        StatusCode::OK
    } else {
        StatusCode::SERVICE_UNAVAILABLE
    };
    let body = serde_json::json!({
        "status": if healthy { "ok" } else { "unhealthy" },
        "version": env!("CARGO_PKG_VERSION"),
        "database": database,
    });
    (status, Json(body))
}
