//! The plugin helps a person set Foreman up: one test for each stage, each
//! walking `browser/tests/interview-2800b1bd.spec.ts` ("interview-2800b1bd:
//! stage N <id>"). The stages read the plugin, its skill and the README as
//! files of the repo.
use crate::common;

// journey: "interview-2800b1bd"
const JOURNEY: &str = "interview-2800b1bd";

// stage: "plugin-has-setup-skill"
#[test]
fn interview_2800b1bd_stage_1() {
    common::walk(JOURNEY, &["plugin-has-setup-skill"]);
}

// stage: "setup-says-how-to-install"
#[test]
fn interview_2800b1bd_stage_2() {
    common::walk(JOURNEY, &["setup-says-how-to-install"]);
}

// stage: "setup-says-how-to-start"
#[test]
fn interview_2800b1bd_stage_3() {
    common::walk(JOURNEY, &["setup-says-how-to-start"]);
}

// stage: "setup-asks-before-running"
#[test]
fn interview_2800b1bd_stage_4() {
    common::walk(JOURNEY, &["setup-asks-before-running"]);
}

// stage: "plugin-holds-pointer-and-setup"
#[test]
fn interview_2800b1bd_stage_5() {
    common::walk(JOURNEY, &["plugin-holds-pointer-and-setup"]);
}

// stage: "repo-lists-no-marketplace"
#[test]
fn interview_2800b1bd_stage_6() {
    common::walk(JOURNEY, &["repo-lists-no-marketplace"]);
}

// stage: "readme-adds-from-codemyspec"
#[test]
fn interview_2800b1bd_stage_7() {
    common::walk(JOURNEY, &["readme-adds-from-codemyspec"]);
}
