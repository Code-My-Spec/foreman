//! From telling Claude how the work goes to a line they say is right: one test
//! for each stage, each walking `browser/tests/interview-2dc572d1.spec.ts`
//! ("interview-2dc572d1: stage N <id>").
use crate::common;

// journey: "interview-2dc572d1"
const JOURNEY: &str = "interview-2dc572d1";

// stage: "describe-work"
#[test]
fn interview_2dc572d1_stage_1() {
    common::walk(JOURNEY, &["describe-work"]);
}

// stage: "agent-tools"
#[test]
fn interview_2dc572d1_stage_2() {
    common::walk(JOURNEY, &["describe-work", "agent-tools"]);
}

// stage: "correct-line"
#[test]
fn interview_2dc572d1_stage_3() {
    common::walk(JOURNEY, &["agent-tools", "correct-line"]);
}

// stage: "send-back"
#[test]
fn interview_2dc572d1_stage_4() {
    common::walk(JOURNEY, &["correct-line", "send-back"]);
}

// stage: "many-lines"
#[test]
fn interview_2dc572d1_stage_5() {
    common::walk(JOURNEY, &["send-back", "many-lines"]);
}

// stage: "full-factory"
#[test]
fn interview_2dc572d1_stage_6() {
    common::walk(JOURNEY, &["many-lines", "full-factory"]);
}
