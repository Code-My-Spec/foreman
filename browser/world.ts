// What every journey's walk shares.
import type { Page, TestInfo } from '@playwright/test';

// A stage's test walks that stage alone: GIVEN names the stage before it, and
// the app makes the state the walk leaves there (src/server/givens.rs). It
// answers the addresses the walk had kept. Call this last in a journey's
// `beforeAll`, with `links` where the journey keeps addresses. With no GIVEN
// the walk starts from nothing and this does nothing.
//
// So anything a stage needs from an earlier stage is a name the journey's
// file fixes, the page the person stands on, or an address kept in `links`.
export async function startsWhereGiven(journey: string, page: Page, links: Record<string, string> = {}) {
  const stage = process.env.GIVEN;
  if (!stage) return;
  const reply = await page.request.post(`/dev/given/${journey}/${stage}`);
  if (!reply.ok()) throw new Error(await reply.text());
  const start: { links: Record<string, string> } = await reply.json();
  Object.assign(links, start.links);
}

// Waits until the page has woken up in the browser. A form or a link works
// before that; a button that changes the page in place does not.
export async function awake(page: Page) {
  await page.locator('html[data-awake]').waitFor();
}

// With SLIDES_DIR set (`just demo`), a walk leaves a screenshot of each
// stage's last page there, named <journey>/<nn>-<stage>.png: what the owner
// looks at to approve.
const slides: Record<string, number> = {};
export async function slide(page: Page, info: TestInfo) {
  const dir = process.env.SLIDES_DIR;
  if (!dir) return;
  const journey = info.file.replace(/^.*\//, '').replace(/\.spec\.ts$/, '');
  const n = (slides[journey] = (slides[journey] ?? 0) + 1);
  await page.screenshot({ path: `${dir}/${journey}/${String(n).padStart(2, '0')}-${info.title}.png`, fullPage: true });
}
