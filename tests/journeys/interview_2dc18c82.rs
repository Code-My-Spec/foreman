//! The factory pin moves to the revision where a step ends beside held ones: one
//! test for each stage, each walking `browser/tests/interview-2dc18c82.spec.ts`
//! ("interview-2dc18c82: stage N <id>").
use crate::common;

// journey: "interview-2dc18c82"
const JOURNEY: &str = "interview-2dc18c82";

// stage: "factory-pin-moved"
#[test]
fn interview_2dc18c82_stage_1() {
    common::walk(JOURNEY, &["factory-pin-moved"]);
}

// stage: "step-ends-beside-held-steps"
#[test]
fn interview_2dc18c82_stage_2() {
    common::walk(JOURNEY, &["step-ends-beside-held-steps"]);
}
