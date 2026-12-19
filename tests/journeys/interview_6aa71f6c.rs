//! The names in a crowded station can be read: one test for each stage, each walking
//! `browser/tests/interview-6aa71f6c.spec.ts` ("interview-6aa71f6c: stage N <id>"). Each stage makes its
//! own folder, so each walks alone.
use crate::common;

// journey: "interview-6aa71f6c"
const JOURNEY: &str = "interview-6aa71f6c";

// stage: "names-readable"
#[test]
fn interview_6aa71f6c_stage_1() {
    common::walk(JOURNEY, &["names-readable"]);
}

// stage: "state-shared"
#[test]
fn interview_6aa71f6c_stage_2() {
    common::walk(JOURNEY, &["state-shared"]);
}

// stage: "name-on-hover"
#[test]
fn interview_6aa71f6c_stage_3() {
    common::walk(JOURNEY, &["name-on-hover"]);
}
