//! The board fits a crowded factory: one test for each stage, each walking
//! `browser/tests/interview-5f53a4f7.spec.ts` ("interview-5f53a4f7: stage N
//! <id>"). Each stage makes its own folder, so each walks alone.
use crate::common;

// journey: "interview-5f53a4f7"
const JOURNEY: &str = "interview-5f53a4f7";

// stage: "done-latest-three"
#[test]
fn interview_5f53a4f7_stage_1() {
    common::walk(JOURNEY, &["done-latest-three"]);
}

// stage: "crowded-compact"
#[test]
fn interview_5f53a4f7_stage_2() {
    common::walk(JOURNEY, &["crowded-compact"]);
}

// stage: "send-back-band-short"
#[test]
fn interview_5f53a4f7_stage_3() {
    common::walk(JOURNEY, &["send-back-band-short"]);
}
