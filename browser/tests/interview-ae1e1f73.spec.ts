// The journey interview-ae1e1f73, one test per stage, named "interview-ae1e1f73: stage N <id>".
// The owner "tells Claude" through Claude's tools (POST /mcp); the screen (GET /screen) is only looked at.
// The factory folder is made here, in a temp dir: a factory.json and a `hooks.perform` program that does
// each step. Foreman starts the factory for the folder.
// Things are found as a person finds them: by the words on them and by where they sit on the page.
// Each stage runs alone, on an empty database.
import { test, expect, type Page, type Locator } from '@playwright/test';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { slide } from '../world';
import { cardNow } from './board';

let page: Page;
test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
});
test.afterEach(async ({}, info) => slide(page, info));

// ---- Claude's tools, and the screen -----------------------------------------------------------

let rpcId = 0;
async function tell(tool: string, args: Record<string, unknown> = {}) {
  const res = await page.request.post('/mcp', {
    data: { jsonrpc: '2.0', id: ++rpcId, method: 'tools/call', params: { name: tool, arguments: args } },
  });
  expect(res.ok(), `${tool} answered`).toBeTruthy();
  const body = await res.json();
  const text: string =
    ((body.result?.content ?? []) as { text?: string }[]).map((c) => c.text ?? '').join('\n') || body.error?.message || '';
  return { refused: Boolean(body.error || body.result?.isError), text };
}
async function say(tool: string, args: Record<string, unknown> = {}) {
  const r = await tell(tool, args);
  expect(r.refused, `${tool} was refused: ${r.text}`).toBe(false);
  return r.text;
}

async function screen(): Promise<string> {
  const res = await page.goto('/screen');
  expect(res?.ok(), 'the screen is there').toBeTruthy();
  return (await page.locator('body').innerText()).toLowerCase();
}

async function noControls() {
  const n = await page
    .locator('button, input, select, textarea, form, a, [role=button], [role=link], [contenteditable=true]')
    .count();
  expect(n, 'the screen offers no button, field or link').toBe(0);
  const html = await (await page.request.get('/screen')).text();
  expect(html, 'the page has no form').not.toMatch(/<form[\s>]/i);
  expect(html, 'the page has no button').not.toMatch(/<button[\s>]/i);
  expect(html, 'the page has no field').not.toMatch(/<(input|select|textarea)[\s>]/i);
  expect(html, 'the page has no link').not.toMatch(/<a[\s>]/i);
}

// ---- the folder -----------------------------------------------------------------------------

type Shape = { stations: unknown[]; workflows: unknown[]; operations: unknown[] };

const FACTORY = (shape: Shape) => ({
  lines: [{ name: 'line', stations: shape.stations }],
  workers: [{ name: 'writer' }, { name: 'checker' }, { name: 'manager' }],
  workflows: [...shape.workflows, { name: 'fix', steps: [{ name: 'fix', actor: 'maya' }] }],
  routings: [{ kind: 'post', version: 1, operations: shape.operations }],
  hold: { worker: 'manager', run: 'fix' },
  hooks: { perform: [process.execPath, 'STEP'], check: [], parts: [] },
  events: [],
});

// Does one step: a script's or an agent's step is done; anyone else's is not done yet. A work that has a
// `hang-<name>` file beside the folder stays at its `check` step until `release-<name>` is there.
const STEP_JS = `
const fs = require('fs');
const path = require('path');
const state = __dirname + '-state';
let raw = '';
process.stdin.on('data', (d) => (raw += d));
process.stdin.on('end', () => {
  const { step, traveler } = JSON.parse(raw);
  if (step.actor !== 'agent' && step.actor !== 'script') {
    process.stdout.write('{}');
    return;
  }
  const finish = () => process.stdout.write(JSON.stringify({ verdict: 'done', note: step.name + ' ended' }));
  if (step.name === 'check' && fs.existsSync(path.join(state, 'hang-' + traveler.key))) {
    const t0 = Date.now();
    const timer = setInterval(() => {
      if (fs.existsSync(path.join(state, 'release-' + traveler.key)) || Date.now() - t0 > 110000) {
        clearInterval(timer);
        finish();
      }
    }, 200);
    return;
  }
  finish();
});
`;

const UP = `#!/bin/sh
# Runs the factory until you stop it. What's on the line is kept in plant.db.
cd "$(dirname "$0")" || exit 1
H="\${HARNESS:-../factory/target/release/harness}"
rm -f plant.db.port
"$H" serve factory.json --db plant.db --port 0 &
S=$!
trap 'kill $S 2>/dev/null' EXIT
while [ ! -s plant.db.port ]; do kill -0 $S || exit 1; sleep 0.2; done
"$H" work --url "http://127.0.0.1:$(cat plant.db.port)" --name test --free writer=5 --free checker=5 --free manager=1
`;

function makeFolder(shape: Shape): { dir: string; state: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'foreman-ae1e-'));
  const state = dir + '-state';
  fs.mkdirSync(state, { recursive: true });
  const factory = JSON.parse(JSON.stringify(FACTORY(shape)).replace('"STEP"', JSON.stringify(path.join(dir, 'step.js'))));
  fs.writeFileSync(path.join(dir, 'factory.json'), JSON.stringify(factory, null, 2));
  fs.writeFileSync(path.join(dir, 'step.js'), STEP_JS);
  fs.writeFileSync(path.join(dir, 'up'), UP, { mode: 0o755 });
  return { dir, state };
}

function snapshot(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      const rel = path.relative(dir, p);
      if (e.name.startsWith('plant.db') || rel === 'work' || rel.startsWith('work' + path.sep)) continue;
      if (e.isDirectory()) walk(p);
      else out[rel] = fs.readFileSync(p, 'utf8') + '@' + fs.statSync(p).mtimeMs;
    }
  };
  walk(dir);
  return out;
}

async function travelers(dir: string): Promise<string> {
  const port = fs.readFileSync(path.join(dir, 'plant.db.port'), 'utf8').trim();
  const r = await fetch(`http://127.0.0.1:${port}/travelers`);
  return JSON.stringify(await r.json());
}

async function waitsFor(names: string[]) {
  await expect
    .poll(async () => (await say('waiting')).toLowerCase(), { message: `${names.join(', ')} wait on the owner`, timeout: 40_000, intervals: [300, 500, 1000] })
    .toEqual(expect.stringMatching(new RegExp(names.map((n) => `(?=[\\s\\S]*${n})`).join(''))));
}

// ---- looking at the board ------------------------------------------------------------------------

const STATIONS = ['making', 'reviewing', 'shipped'];
// `making` runs a script; `reviewing` waits on the owner; `shipped` is the end.
const SHAPE: Shape = {
  stations: [
    { name: 'making', worker: 'writer', buffer: 20 },
    { name: 'reviewing', worker: 'checker', buffer: 20 },
    { name: 'shipped' },
  ],
  workflows: [
    { name: 'make', steps: [{ name: 'check', actor: 'script' }] },
    { name: 'review', steps: [{ name: 'read', actor: 'maya' }] },
  ],
  operations: [{ at: 'making', run: 'make' }, { at: 'reviewing', run: 'review' }, { at: 'shipped' }],
};

async function orderAll(names: string[]) {
  for (const n of names) await say('order_work', { kind: 'post', name: n, about: 'one of the works' });
  await waitsFor(names);
}

async function boardShows(names: string[]) {
  await expect
    .poll(
      async () => {
        const t = await screen();
        return names.every((n) => t.includes(n));
      },
      { message: 'the board shows every work', timeout: 40_000, intervals: [500, 1000] },
    )
    .toBe(true);
}

// What a reload would lose: a value kept in the page, and a mark on each card's own element.
async function plant(token: string, cards: string[]) {
  await page.evaluate(
    ({ token, cards }) => {
      (window as any).__alive = token;
      const own = (e: Element) =>
        [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim().toLowerCase();
      for (const name of cards) {
        const el = [...document.body.querySelectorAll('*')].find((e) => own(e) === name);
        if (el) (el as any).__kept = true;
      }
    },
    { token, cards },
  );
}
async function alive(token: string): Promise<boolean> {
  return await page.evaluate((t) => (window as any).__alive === t, token);
}
async function untouched(name: string): Promise<boolean> {
  return await page.evaluate((name) => {
    const own = (e: Element) =>
      [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim().toLowerCase();
    const el = [...document.body.querySelectorAll('*')].find((e) => own(e) === name);
    return !!el && (el as any).__kept === true;
  }, name);
}
async function watchChanges() {
  await page.evaluate(() => {
    (window as any).__muts = 0;
    new MutationObserver((l) => ((window as any).__muts += l.length)).observe(document.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    });
  });
}
const mutations = () => page.evaluate(() => (window as any).__muts as number);
const openedStations = () => page.evaluate(() => [...document.querySelectorAll('details')].map((d) => d.open));
const scrolled = () => page.evaluate(() => window.scrollY);

// Opens a station and scrolls down, as an owner reading the board does.
async function readsTheBoard() {
  await page.setViewportSize({ width: 1000, height: 220 });
  await screen();
  await page.locator('summary').first().click();
  expect((await openedStations()).some(Boolean), 'a station is opened').toBe(true);
  await page.evaluate(() => window.scrollTo(0, 60));
  const y = await scrolled();
  expect(y, 'the board is scrolled down').toBeGreaterThan(0);
  return { opened: await openedStations(), y };
}

// ---- the stages ----------------------------------------------------------------------------------

test('interview-ae1e1f73: stage 1 never-reloads', async () => {
  test.setTimeout(240_000);
  const { dir } = makeFolder(SHAPE);
  await say('open_folder', { path: dir });
  const names = ['ant', 'bee', 'cat', 'dog', 'eel'];
  await orderAll(names);
  await boardShows(names);
  const was = await readsTheBoard();
  await plant('same-page', names);
  await watchChanges();

  // Left open, with nothing changing on the line, for longer than the board once took to reload.
  await page.waitForTimeout(7_000);

  expect(await alive('same-page'), 'the page did not reload itself').toBe(true);
  expect(await mutations(), 'nothing on the page changed or flickered').toBe(0);
  expect(await openedStations(), 'the station the owner opened stays open').toEqual(was.opened);
  expect(await scrolled(), 'the scroll position stays').toBe(was.y);
  for (const n of names) expect(await untouched(n), `${n}'s card stays as it was`).toBe(true);
});

test('interview-ae1e1f73: stage 2 changes-in-place', async () => {
  test.setTimeout(300_000);
  const { dir } = makeFolder(SHAPE);
  await say('open_folder', { path: dir });
  const others = ['bee', 'dog', 'eel'];
  await orderAll(['ant', ...others]);
  await boardShows(['ant', ...others]);
  const was = await readsTheBoard();
  await plant('same-page', ['ant', ...others]);
  const still = async (why: string, cards: string[]) => {
    expect(await alive('same-page'), `${why}: the page did not reload`).toBe(true);
    expect(await openedStations(), `${why}: the opened station stays open`).toEqual(was.opened);
    expect(await scrolled(), `${why}: the scroll position stays`).toBe(was.y);
    for (const n of cards) expect(await untouched(n), `${why}: ${n}'s card is untouched`).toBe(true);
  };

  // A work starts waiting on a person: within about 2 seconds its card shows it, and no other card is touched.
  await say('order_work', { kind: 'post', name: 'cat', about: 'one more' });
  await waitsFor(['cat']);
  await expect
    .poll(() => cardNow(page, 'cat', STATIONS), {
      message: 'cat shows waiting on maya within about 2 seconds',
      timeout: 3_000,
      intervals: [100, 200],
    })
    .toContain('waiting on maya');
  await still('cat arrives', ['ant', ...others]);

  // A work finishes, and moves to another station.
  await say('yes', { name: 'ant' });
  await expect
    .poll(async () => (await say('waiting')).toLowerCase().includes('ant'), {
      message: 'ant is no longer waiting',
      timeout: 40_000,
      intervals: [200, 300],
    })
    .toBe(false);
  await expect
    .poll(() => cardNow(page, 'ant', STATIONS), {
      message: 'ant shows done at shipped within about 2 seconds',
      timeout: 3_000,
      intervals: [100, 200],
    })
    .toMatch(/shipped.*\bdone\b/);
  await still('ant finishes', others);

  // The page only reads.
  await noControls();
});

test('interview-ae1e1f73: stage 3 out-of-touch', async () => {
  test.setTimeout(300_000);
  const { dir } = makeFolder(SHAPE);
  await say('open_folder', { path: dir });
  const names = ['ant', 'bee'];
  await orderAll(names);
  await boardShows(names);
  await screen();
  await plant('same-page', names);
  const body = page.locator('body');

  // Touch with Foreman is lost: the board's reads fail.
  await page.route('**/screen/board*', (route) => route.abort());
  await expect(body, 'a note says the board is not up to date').toContainText(/not up to date/i, { timeout: 8_000 });
  expect(await alive('same-page'), 'the page did not reload').toBe(true);
  for (const n of names) expect(await untouched(n), `${n}'s card stays as it was`).toBe(true);
  expect(await cardNow(page, 'ant', STATIONS), 'ant still shows waiting').toContain('waiting on maya');

  // The line moves while the board is out of touch.
  await say('order_work', { kind: 'post', name: 'cat', about: 'while out of touch' });
  await waitsFor(['cat']);

  // Touch returns: the note goes, and the board shows the line as it now is.
  await page.unroute('**/screen/board*');
  await expect(body, 'the note goes away').not.toContainText(/not up to date/i, { timeout: 8_000 });
  await expect
    .poll(() => cardNow(page, 'cat', STATIONS), { message: 'the board shows cat', timeout: 8_000, intervals: [200, 500] })
    .toContain('waiting on maya');
  expect(await alive('same-page'), 'the page did not reload').toBe(true);
  for (const n of names) expect(await untouched(n), `${n}'s card is untouched`).toBe(true);
});
