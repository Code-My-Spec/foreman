//! Claude Code gets the Foreman tools from one plugin: one test for each stage,
//! each walking `browser/tests/interview-dedd660c.spec.ts` ("interview-dedd660c:
//! stage N <id>"). The stages read the plugin, the marketplace and the README
//! as files of the repo.
use crate::common;

// journey: "interview-dedd660c"
const JOURNEY: &str = "interview-dedd660c";

// stage: "plugin-points-at-foreman"
#[test]
fn interview_dedd660c_stage_1() {
    common::walk(JOURNEY, &["plugin-points-at-foreman"]);
}

// stage: "plugin-holds-nothing-else"
#[test]
fn interview_dedd660c_stage_2() {
    common::walk(JOURNEY, &["plugin-holds-nothing-else"]);
}

// stage: "plugin-says-what-foreman-is"
#[test]
fn interview_dedd660c_stage_3() {
    common::walk(JOURNEY, &["plugin-says-what-foreman-is"]);
}

// stage: "no-foreman-no-tools"
#[test]
fn interview_dedd660c_stage_4() {
    common::walk(JOURNEY, &["no-foreman-no-tools"]);
}

// stage: "repo-is-a-marketplace"
#[test]
fn interview_dedd660c_stage_5() {
    common::walk(JOURNEY, &["repo-is-a-marketplace"]);
}

// stage: "readme-says-how"
#[test]
fn interview_dedd660c_stage_6() {
    common::walk(JOURNEY, &["readme-says-how"]);
}
