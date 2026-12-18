//! Foreman as only the screen of an opened folder and the chat in place of its
//! desk: one test for each stage, each walking
//! `browser/tests/interview-d7e76682.spec.ts`
//! ("interview-d7e76682: stage N <id>"). Each stage makes its own folder, so
//! each walks alone.
use crate::common;

// journey: "interview-d7e76682"
const JOURNEY: &str = "interview-d7e76682";

// stage: "no-line-in-chat"
#[test]
fn interview_d7e76682_stage_1() {
    common::walk(JOURNEY, &["no-line-in-chat"]);
}

// stage: "folder-line-shown"
#[test]
fn interview_d7e76682_stage_2() {
    common::walk(JOURNEY, &["folder-line-shown"]);
}

// stage: "desk-kept"
#[test]
fn interview_d7e76682_stage_3() {
    common::walk(JOURNEY, &["desk-kept"]);
}
