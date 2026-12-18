//! What Foreman keeps on the owner's machine: the factory folder opened. Nothing here knows a rule.
use sqlx::{Row, SqlitePool};

use super::Result;

/// The factory folder opened, if one was.
pub async fn load_folder(db: &SqlitePool) -> Result<Option<String>> {
    Ok(sqlx::query("select path from folder where id = 1")
        .fetch_optional(db)
        .await?
        .map(|row| row.get::<String, _>("path")))
}

pub async fn save_folder(db: &SqlitePool, path: &str) -> Result<()> {
    sqlx::query(
        "insert into folder (id, path) values (1, ?) on conflict(id) do update set path = excluded.path",
    )
    .bind(path)
    .execute(db)
    .await?;
    Ok(())
}
