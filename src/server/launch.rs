//! What a bare `foreman` settles before it serves: the folder to open, the
//! address (this machine only), the port, and the database, each only where
//! the person gave no setting. A setting that is given (`DATABASE_URL`, `IP`,
//! `PORT`) is left exactly as it is. It also says, in words, where the board
//! and Claude Code are. Dioxus reads `IP` and `PORT` itself and `connect`
//! reads `DATABASE_URL`, so what is settled is put there.
use std::{
    io::{Read, Write},
    net::{IpAddr, SocketAddr, TcpListener, TcpStream},
    path::{Path, PathBuf},
    sync::OnceLock,
    time::Duration,
};

/// What Foreman says for a folder that holds no factory.
pub const NO_FACTORY: &str = "No factory in this folder: tell Claude which folder to open.";

/// The port Foreman tries first.
pub const USUAL_PORT: u16 = 4747;

/// What to open once the database is ready.
#[derive(Clone, Debug)]
pub struct Start {
    /// A folder that holds a factory, to open.
    pub folder: Option<PathBuf>,
    /// No folder was named and the database was given: open the one kept last.
    pub reopen: bool,
}

/// The file that names the port of the Foreman running on this machine.
static PORT_FILE: OnceLock<PathBuf> = OnceLock::new();

/// Settles what the person did not, and says where the board and Claude Code
/// are. `Ok(None)` when Foreman is already running: it has said so, and there
/// is nothing to start. `Err` is the words to print before stopping.
pub fn settle() -> Result<Option<Start>, String> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if args.len() > 1 {
        return Err("usage: foreman [folder]".to_string());
    }
    let given_database = std::env::var_os("DATABASE_URL").is_some();

    let mut kept = None;
    if !given_database {
        let home = std::env::var_os("HOME")
            .map(PathBuf::from)
            .filter(|h| !h.as_os_str().is_empty())
            .ok_or("HOME is not set: Foreman keeps its database in a folder under it")?;
        let dir = home.join(".foreman");
        std::fs::create_dir_all(&dir).map_err(|e| format!("cannot make {}: {e}", dir.display()))?;
        std::env::set_var(
            "DATABASE_URL",
            format!("sqlite:{}?mode=rwc", dir.join("foreman.db").display()),
        );
        kept = Some(dir);
    }

    if std::env::var_os("IP").is_none() {
        std::env::set_var("IP", "127.0.0.1");
    }
    let ip = std::env::var("IP").unwrap_or_default();

    // Another Foreman with this database, answering: say so and start nothing.
    if let Some(dir) = &kept {
        let file = dir.join("foreman.port");
        if let Some(port) = std::fs::read_to_string(&file)
            .ok()
            .and_then(|t| t.trim().parse::<u16>().ok())
        {
            if answers(port) {
                println!("Foreman is already running.");
                addresses("127.0.0.1", port);
                return Ok(None);
            }
        }
    }

    let port = match std::env::var("PORT")
        .ok()
        .and_then(|p| p.parse::<u16>().ok())
    {
        Some(port) => port,
        None => {
            let port = free_port(&ip);
            std::env::set_var("PORT", port.to_string());
            port
        }
    };
    if let Some(dir) = &kept {
        let file = dir.join("foreman.port");
        if std::fs::write(&file, format!("{port}\n")).is_ok() {
            let _ = PORT_FILE.set(file);
        }
    }

    let mut folder = match args.first() {
        Some(a) => Some(std::fs::canonicalize(a).unwrap_or_else(|_| PathBuf::from(a))),
        None if !given_database => std::env::current_dir().ok(),
        None => None,
    };
    let reopen = args.is_empty() && given_database;

    addresses(&ip, port);
    if let Some(f) = &folder {
        if !f.is_dir() {
            println!("There is no folder {}.", f.display());
            folder = None;
        } else if !f.join("factory.json").is_file() {
            println!("{NO_FACTORY}");
            folder = None;
        }
    }
    Ok(Some(Start { folder, reopen }))
}

/// Forgets the port of this Foreman: called when it is told to stop.
pub fn forget() {
    if let Some(file) = PORT_FILE.get() {
        let _ = std::fs::remove_file(file);
    }
}

/// The two addresses, one on each line.
fn addresses(ip: &str, port: u16) {
    let host = if ip == "0.0.0.0" || ip == "::" {
        "127.0.0.1"
    } else {
        ip
    };
    println!("Board: http://{host}:{port}/screen");
    println!("Claude Code: http://{host}:{port}/mcp");
}

/// The usual port when it can be had on `ip`, else one that is free.
fn free_port(ip: &str) -> u16 {
    let Ok(ip) = ip.parse::<IpAddr>() else {
        return USUAL_PORT;
    };
    if TcpListener::bind(SocketAddr::new(ip, USUAL_PORT)).is_ok() {
        return USUAL_PORT;
    }
    TcpListener::bind(SocketAddr::new(ip, 0))
        .and_then(|l| l.local_addr())
        .map_or(USUAL_PORT, |a| a.port())
}

/// Whether a Foreman answers `/health` on `port` of this machine.
fn answers(port: u16) -> bool {
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    let Ok(mut stream) = TcpStream::connect_timeout(&addr, Duration::from_secs(2)) else {
        return false;
    };
    let _ = stream.set_read_timeout(Some(Duration::from_secs(2)));
    if stream
        .write_all(b"GET /health HTTP/1.0\r\nHost: 127.0.0.1\r\n\r\n")
        .is_err()
    {
        return false;
    }
    let mut head = [0u8; 12];
    stream.read_exact(&mut head).is_ok() && head.ends_with(b" 200")
}

/// Where the program is: its folder, for what is installed beside it.
pub fn beside() -> Option<PathBuf> {
    let exe = std::env::current_exe().ok()?;
    let dir: &Path = exe.parent()?;
    Some(dir.to_path_buf())
}
