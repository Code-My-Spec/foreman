//! The justfile's recipes, run by `just` in a folder of their own with a
//! `cargo` that only writes down what it was asked to do.
use std::{fs, os::unix::fs::PermissionsExt, path::Path, process::Command};

fn program(path: &Path, script: &str) {
    fs::create_dir_all(path.parent().expect("a folder")).expect("the folder");
    fs::write(path, script).expect("the program");
    fs::set_permissions(path, fs::Permissions::from_mode(0o755)).expect("executable");
}

/// A harness already built may be of an older pin, and only cargo's install
/// compares the two.
#[test]
fn a_harness_already_built_is_still_put_to_cargo() {
    let folder = std::env::temp_dir().join(format!("foreman-harness-{}", std::process::id()));
    let asked = folder.join("asked");
    program(
        &folder.join("cargo/bin/cargo"),
        "#!/bin/sh\necho \"$@\" >> \"$ASKED\"\n",
    );
    program(&folder.join("target/harness/bin/harness"), "#!/bin/sh\n");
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
    assert!(
        asked.starts_with("install ") && asked.contains(" --root target/harness "),
        "cargo was asked: {asked:?}"
    );
}
