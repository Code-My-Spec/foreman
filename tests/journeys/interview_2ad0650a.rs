//! Foreman leaving a running factory alone and stopping only the factory it
//! started: one test for each stage, each walking
//! `browser/tests/interview-2ad0650a.spec.ts`
//! ("interview-2ad0650a: stage N <id>"). Each stage makes its own folder, so
//! each walks alone.
use crate::common;

// journey: "interview-2ad0650a"
const JOURNEY: &str = "interview-2ad0650a";

// stage: "running-factory-kept"
#[test]
fn interview_2ad0650a_stage_1() {
    common::walk(JOURNEY, &["running-factory-kept"]);
}

// stage: "started-factory-stops"
#[test]
fn interview_2ad0650a_stage_2() {
    common::walk(JOURNEY, &["started-factory-stops"]);
}
