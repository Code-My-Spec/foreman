//! A step is only its name, who does it and where it sends work back: one
//! test for each stage, each walking `browser/tests/interview-5e2bc4e1.spec.ts`
//! ("interview-5e2bc4e1: stage N <id>"). Each stage opens the folder itself,
//! so each walks alone.
use crate::common;

// journey: "interview-5e2bc4e1"
const JOURNEY: &str = "interview-5e2bc4e1";

// stage: "plain-steps"
#[test]
fn interview_5e2bc4e1_stage_1() {
    common::walk(JOURNEY, &["plain-steps"]);
}

// stage: "line-kept"
#[test]
fn interview_5e2bc4e1_stage_2() {
    common::walk(JOURNEY, &["line-kept"]);
}

// stage: "pass-shown"
#[test]
fn interview_5e2bc4e1_stage_3() {
    common::walk(JOURNEY, &["pass-shown"]);
}
