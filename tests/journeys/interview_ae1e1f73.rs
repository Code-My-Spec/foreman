//! The board changes in place and never reloads itself: one test for each
//! stage, each walking `browser/tests/interview-ae1e1f73.spec.ts`
//! ("interview-ae1e1f73: stage N <id>"). Each stage makes its own folder, so
//! each walks alone.
use crate::common;

// journey: "interview-ae1e1f73"
const JOURNEY: &str = "interview-ae1e1f73";

// stage: "never-reloads"
#[test]
fn interview_ae1e1f73_stage_1() {
    common::walk(JOURNEY, &["never-reloads"]);
}

// stage: "changes-in-place"
#[test]
fn interview_ae1e1f73_stage_2() {
    common::walk(JOURNEY, &["changes-in-place"]);
}

// stage: "out-of-touch"
#[test]
fn interview_ae1e1f73_stage_3() {
    common::walk(JOURNEY, &["out-of-touch"]);
}
