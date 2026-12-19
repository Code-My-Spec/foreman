//! Foreman starts with one command: one test for each stage, each walking
//! `browser/tests/interview-7f43417e.spec.ts` ("interview-7f43417e: stage N
//! <id>"). Each stage starts the program itself, in folders and a home of its own.
use crate::common;

// journey: "interview-7f43417e"
const JOURNEY: &str = "interview-7f43417e";

// stage: "start-in-folder"
#[test]
fn interview_7f43417e_stage_1() {
    common::walk(JOURNEY, &["start-in-folder"]);
}

// stage: "start-in-other-folder"
#[test]
fn interview_7f43417e_stage_2() {
    common::walk(JOURNEY, &["start-in-other-folder"]);
}

// stage: "no-factory-says-so"
#[test]
fn interview_7f43417e_stage_3() {
    common::walk(JOURNEY, &["no-factory-says-so"]);
}

// stage: "needs-no-settings"
#[test]
fn interview_7f43417e_stage_4() {
    common::walk(JOURNEY, &["needs-no-settings"]);
}

// stage: "already-running"
#[test]
fn interview_7f43417e_stage_5() {
    common::walk(JOURNEY, &["already-running"]);
}

// stage: "settings-still-work"
#[test]
fn interview_7f43417e_stage_6() {
    common::walk(JOURNEY, &["settings-still-work"]);
}

// stage: "this-machine-only"
#[test]
fn interview_7f43417e_stage_7() {
    common::walk(JOURNEY, &["this-machine-only"]);
}

// stage: "release-folder"
#[test]
fn interview_7f43417e_stage_8() {
    common::walk(JOURNEY, &["release-folder"]);
}
