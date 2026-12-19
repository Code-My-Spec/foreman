//! The board shows finished work as done and puts the cards first: one test
//! for each stage, each walking `browser/tests/interview-cd056da3.spec.ts`
//! ("interview-cd056da3: stage N <id>"). Each stage makes its own folder, so
//! each walks alone.
use crate::common;

// journey: "interview-cd056da3"
const JOURNEY: &str = "interview-cd056da3";

// stage: "arrived-is-done"
#[test]
fn interview_cd056da3_stage_1() {
    common::walk(JOURNEY, &["arrived-is-done"]);
}

// stage: "cards-first"
#[test]
fn interview_cd056da3_stage_2() {
    common::walk(JOURNEY, &["cards-first"]);
}
