use crate::common;

// The page wakes up in a real browser: what no fetched page can show. A
// journey's stage tests are written the same way, in `tests/journeys/`.
#[test]
fn the_page_wakes_up_in_a_browser() {
    common::walk("first-visit", &["the-page-wakes-up"]);
}
