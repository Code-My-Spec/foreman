//! The screen as a board that can be read at a glance: one test for each
//! stage, each walking `browser/tests/interview-360a9229.spec.ts`
//! ("interview-360a9229: stage N <id>"). Each stage makes its own folder, so
//! each walks alone.
use crate::common;

// journey: "interview-360a9229"
const JOURNEY: &str = "interview-360a9229";

// stage: "rail-and-columns"
#[test]
fn interview_360a9229_stage_1() {
    common::walk(JOURNEY, &["rail-and-columns"]);
}

// stage: "work-cards"
#[test]
fn interview_360a9229_stage_2() {
    common::walk(JOURNEY, &["work-cards"]);
}

// stage: "send-backs-on-rail"
#[test]
fn interview_360a9229_stage_3() {
    common::walk(JOURNEY, &["send-backs-on-rail"]);
}

// stage: "hold-and-crowd"
#[test]
fn interview_360a9229_stage_4() {
    common::walk(JOURNEY, &["hold-and-crowd"]);
}

// stage: "board-stays-current"
#[test]
fn interview_360a9229_stage_5() {
    common::walk(JOURNEY, &["board-stays-current"]);
}
