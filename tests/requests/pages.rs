use crate::common::*;

// The home page is rendered on the server.
#[sqlx::test]
async fn home_is_rendered_on_the_server(db: SqlitePool) {
    let browser = browse(&db).await;
    let body = page(&browser, "/").await;
    assert!(body.contains("Foreman</h1>"), "{body}");
}

// An address with no page answers 404, with words a person can read.
#[sqlx::test]
async fn an_address_with_no_page_is_a_404(db: SqlitePool) {
    let browser = browse(&db).await;
    let res = browser.get("/no/such/page").await;
    assert_eq!(res.status_code(), 404);
    assert!(res.text().contains("Page not found"));
}

// A post another site's page sends is refused before the app sees it; one
// from the app's own page is not.
#[sqlx::test]
async fn a_post_sent_from_another_site_is_refused(db: SqlitePool) {
    let browser = browse(&db).await;
    let res = browser
        .post("/dev/given/a-journey/a-stage")
        .add_header("sec-fetch-site", "cross-site")
        .await;
    assert_eq!(res.status_code(), 403);

    let res = browser
        .post("/dev/given/a-journey/a-stage")
        .add_header("sec-fetch-site", "same-origin")
        .expect_failure()
        .await;
    assert_eq!(res.status_code(), 422);
}

// Every answer carries the headers that keep the app out of other sites'
// frames and its content read as what it is.
#[sqlx::test]
async fn every_answer_carries_the_safety_headers(db: SqlitePool) {
    let browser = browse(&db).await;
    let res = browser.get("/").await;
    assert_eq!(res.header("x-content-type-options"), "nosniff");
    assert_eq!(res.header("x-frame-options"), "DENY");
    assert_eq!(
        res.header("referrer-policy"),
        "strict-origin-when-cross-origin"
    );
    let policy = res.header("content-security-policy");
    let policy = policy.to_str().expect("a policy");
    for part in [
        "default-src 'self'",
        "frame-ancestors 'none'",
        "form-action 'self'",
    ] {
        assert!(policy.contains(part), "{policy}");
    }
}
