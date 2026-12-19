//! The justfile's recipes, run by `just` in a folder of their own with a
//! `cargo` that only writes down what it was asked to do.
use std::{fs, os::unix::fs::PermissionsExt, path::Path, process::Command};

fn program(path: &Path, script: &str) {
    fs::create_dir_all(path.parent().expect("a folder")).expect("the folder");
    fs::write(path, script).expect("the program");
    fs::set_permissions(path, fs::Permissions::from_mode(0o755)).expect("executable");
}

/// Runs `just harness` over a harness installed at `installed`, and says what
/// `cargo` was asked to do.
fn harness_over(installed: &str) -> String {
    let folder = std::env::temp_dir().join(format!(
        "foreman-harness-{}-{installed}",
        std::process::id()
    ));
    let asked = folder.join("asked");
    program(
        &folder.join("cargo/bin/cargo"),
        "#!/bin/sh\necho \"$@\" >> \"$ASKED\"\n",
    );
    program(&folder.join("target/harness/bin/harness"), "#!/bin/sh\n");
    fs::write(
        folder.join("target/harness/.crates.toml"),
        format!("[v1]\n\"harness 0.1.0 (git+https://github.com/Code-My-Spec/factory?rev={installed}#{installed})\" = [\"harness\"]\n"),
    )
    .expect("what is installed");
    fs::copy(
        concat!(env!("CARGO_MANIFEST_DIR"), "/justfile"),
        folder.join("justfile"),
    )
    .expect("the justfile");

    let status = Command::new("just")
        .arg("harness")
        .current_dir(&folder)
        .env("CARGO_HOME", folder.join("cargo"))
        .env("ASKED", &asked)
        .status()
        .expect("just");
    assert!(status.success(), "just harness fails");
    let asked = fs::read_to_string(asked).unwrap_or_default();
    fs::remove_dir_all(folder).expect("the folder goes");
    asked
}

fn pinned() -> &'static str {
    include_str!("../justfile")
        .split_once("harness_rev := \"")
        .and_then(|(_, rest)| rest.split_once('"'))
        .expect("the pinned revision")
        .0
}

#[test]
fn a_harness_of_another_revision_is_built_again() {
    let asked = harness_over("0000000000000000000000000000000000000000");
    assert!(
        asked.starts_with("install ") && asked.contains(&format!("--rev {} ", pinned())),
        "cargo was asked: {asked:?}"
    );
}

#[test]
fn a_harness_of_the_pinned_revision_is_kept() {
    assert_eq!(harness_over(pinned()), "");
}
