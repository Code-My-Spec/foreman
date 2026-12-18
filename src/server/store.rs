//! What Foreman keeps on the owner's machine: the factory's own config, what
//! each step is told and the kit an agent's step gets, and the line being
//! talked about. Nothing here knows a rule.
use factory::Config;
use sqlx::{Row, SqlitePool};

use super::Result;

/// What the factory's model has no place for, kept beside it, for one step.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Kit {
    pub workflow: String,
    pub step: String,
    pub told: String,
    pub skills: Vec<String>,
    pub mcp_servers: Vec<String>,
    pub plugins: Vec<String>,
}

/// Everything Foreman keeps.
#[derive(Clone, Debug, Default)]
pub struct State {
    pub config: Config,
    pub kit: Vec<Kit>,
    pub focus: Option<String>,
}

pub async fn load(db: &SqlitePool) -> Result<State> {
    let config = match sqlx::query("select config from factory where id = 1")
        .fetch_optional(db)
        .await?
    {
        Some(row) => serde_json::from_str(&row.get::<String, _>("config"))?,
        None => Config::default(),
    };
    let rows = sqlx::query(
        "select workflow, step, told, skills, mcp_servers, plugins from step_kit order by workflow, step",
    )
    .fetch_all(db)
    .await?;
    let mut kit = Vec::new();
    for row in rows {
        kit.push(Kit {
            workflow: row.get("workflow"),
            step: row.get("step"),
            told: row.get("told"),
            skills: serde_json::from_str(&row.get::<String, _>("skills"))?,
            mcp_servers: serde_json::from_str(&row.get::<String, _>("mcp_servers"))?,
            plugins: serde_json::from_str(&row.get::<String, _>("plugins"))?,
        });
    }
    let focus = sqlx::query("select line from focus where id = 1")
        .fetch_optional(db)
        .await?
        .map(|row| row.get::<String, _>("line"));
    Ok(State { config, kit, focus })
}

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

pub async fn save(db: &SqlitePool, state: &State) -> Result<()> {
    let mut tx = db.begin().await?;
    sqlx::query(
        "insert into factory (id, config) values (1, ?) on conflict(id) do update set config = excluded.config",
    )
    .bind(serde_json::to_string(&state.config)?)
    .execute(&mut *tx)
    .await?;
    sqlx::query("delete from step_kit")
        .execute(&mut *tx)
        .await?;
    for k in &state.kit {
        sqlx::query(
            "insert into step_kit (workflow, step, told, skills, mcp_servers, plugins) values (?, ?, ?, ?, ?, ?)",
        )
        .bind(&k.workflow)
        .bind(&k.step)
        .bind(&k.told)
        .bind(serde_json::to_string(&k.skills)?)
        .bind(serde_json::to_string(&k.mcp_servers)?)
        .bind(serde_json::to_string(&k.plugins)?)
        .execute(&mut *tx)
        .await?;
    }
    match &state.focus {
        Some(line) => {
            sqlx::query(
                "insert into focus (id, line) values (1, ?) on conflict(id) do update set line = excluded.line",
            )
            .bind(line)
            .execute(&mut *tx)
            .await?;
        }
        None => {
            sqlx::query("delete from focus").execute(&mut *tx).await?;
        }
    }
    tx.commit().await?;
    Ok(())
}
