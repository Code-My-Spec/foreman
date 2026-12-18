//! From opening a factory folder to its work running, answered from chat: one
//! test for each stage, each walking `browser/tests/interview-0614dff8.spec.ts`
//! ("interview-0614dff8: stage N <id>"). Each stage opens the folder itself,
//! so each walks alone.
use crate::common;

// journey: "interview-0614dff8"
const JOURNEY: &str = "interview-0614dff8";

// stage: "open-folder"
#[test]
fn interview_0614dff8_stage_1() {
    common::walk(JOURNEY, &["open-folder"]);
}

// stage: "give-work"
#[test]
fn interview_0614dff8_stage_2() {
    common::walk(JOURNEY, &["give-work"]);
}

// stage: "steps-done"
#[test]
fn interview_0614dff8_stage_3() {
    common::walk(JOURNEY, &["steps-done"]);
}

// stage: "owner-step"
#[test]
fn interview_0614dff8_stage_4() {
    common::walk(JOURNEY, &["owner-step"]);
}

// stage: "send-back-run"
#[test]
fn interview_0614dff8_stage_5() {
    common::walk(JOURNEY, &["send-back-run"]);
}

// stage: "work-done"
#[test]
fn interview_0614dff8_stage_6() {
    common::walk(JOURNEY, &["work-done"]);
}
