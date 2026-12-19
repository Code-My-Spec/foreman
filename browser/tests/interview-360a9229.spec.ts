// The journey interview-360a9229, one test per stage, named "interview-360a9229: stage N <id>".
// The owner "tells Claude" through Claude's tools (POST /mcp); the screen (GET /screen) is only looked at.
// The factory folder is made here, in a temp dir, of the shape the marketing factory has: a factory.json
// and a `hooks.perform` program that does each step. Foreman starts the factory for the folder.
// A card, a rail, a column are found as a person finds them: by the words on them and by where they sit
// on the page; nothing here reads a class name or an id.
// Each stage runs alone, on an empty database.
import { test, expect, type Page, type Locator } from '@playwright/test';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { slide } from '../world';

// What the page can be asked, from inside it: colours, contrast and where a card is.
const HELPERS = String.raw`
(() => {
  let cx;
  const rgba = (css) => {
    if (!cx) { const c = document.createElement('canvas'); c.width = c.height = 1; cx = c.getContext('2d', { willReadFrequently: true }); }
    cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = css; cx.fillRect(0, 0, 1, 1);
    const d = cx.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2], d[3] / 255];
  };
  const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const lum = (c) => 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const canvasBg = () =>
    matchMedia('(prefers-color-scheme: dark)').matches && /dark/.test(getComputedStyle(document.documentElement).colorScheme)
      ? [18, 18, 18, 1] : [255, 255, 255, 1];
  const bgOf = (el) => {
    for (let n = el; n; n = n.parentElement) { const c = rgba(getComputedStyle(n).backgroundColor); if (c[3] > 0.5) return c; }
    return canvasBg();
  };
  const opacityOf = (el) => { let o = 1; for (let n = el; n; n = n.parentElement) o *= parseFloat(getComputedStyle(n).opacity); return o; };
  const textColour = (el) => {
    const bg = bgOf(el); const c = rgba(getComputedStyle(el).color); const a = c[3] * opacityOf(el);
    return [0, 1, 2].map((i) => c[i] * a + bg[i] * (1 - a)).concat([1]);
  };
  const contrastOf = (el) => ratio(textColour(el), bgOf(el));
  const ownText = (e) => [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim().toLowerCase();
  const flat = (s) => s.replace(/\s+/g, ' ').trim().toLowerCase();
  const probe = (must) => {
    const names = Object.keys(must);
    const out = {};
    const all = [...document.body.querySelectorAll('*')];
    for (const name of names) {
      const el = all.find((e) => ownText(e) === name);
      if (!el) { out[name] = null; continue; }
      const others = names.filter((x) => x !== name);
      let card = null;
      for (let n = el; n && n !== document.body; n = n.parentElement) {
        const t = flat(n.textContent || '');
        if (others.some((o) => t.includes(o))) break;
        if (must[name].every((m) => t.includes(m))) { card = n; break; }
      }
      if (!card) { out[name] = null; continue; }
      const r = card.getBoundingClientRect();
      const cs = getComputedStyle(card);
      const parts = [card, ...card.querySelectorAll('*')];
      const leaves = parts.filter((e) => e.children.length === 0 && flat(e.textContent || '') !== '');
      const look = [...new Set(parts.map((e) => { const s = getComputedStyle(e); return s.color + '|' + s.backgroundColor; }))];
      const clipped = parts.some((e) => !(e instanceof SVGElement) && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1) && e.clientWidth > 0);
      const nameBox = el.getBoundingClientRect();
      out[name] = {
        left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height,
        text: flat(card.textContent || ''),
        sig: [cs.backgroundColor, cs.borderTopColor, cs.borderTopWidth, cs.boxShadow].join('|'),
        look,
        clipped,
        minContrast: Math.min(...leaves.map(contrastOf)),
        nameSize: parseFloat(getComputedStyle(el).fontSize),
        nameContrast: contrastOf(el),
        nameBox: { left: nameBox.left, top: nameBox.top, right: nameBox.right, bottom: nameBox.bottom },
        fits: r.left >= 0 && r.right <= innerWidth,
      };
    }
    return out;
  };
  window.__h = {
    probe,
    pageLum: () => lum(bgOf(document.body)),
    styleOf: (el) => ({ size: parseFloat(getComputedStyle(el).fontSize), contrast: contrastOf(el), opacity: opacityOf(el) }),
    sideways: () => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth, body: document.body.scrollWidth }),
  };
})();
`;

let page: Page;
test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  await page.addInitScript(HELPERS);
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
    ((body.result?.content ?? []) as { text?: string }[]).map((c) => c.text ?? '').join('\n') ||
    body.error?.message ||
    '';
  return { refused: Boolean(body.error || body.result?.isError), text };
}
async function say(tool: string, args: Record<string, unknown> = {}) {
  const r = await tell(tool, args);
  expect(r.refused, `${tool} was refused: ${r.text}`).toBe(false);
  return r.text;
}

// Goes to the screen and gives its words, in lower case.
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
}

// ---- the folder -----------------------------------------------------------------------------

type Opts = { two?: boolean; back?: boolean };

const FACTORY = (dir: string, o: Opts = {}) => ({
  lines: [
    {
      name: 'content',
      stations: [
        { name: 'drafting', worker: 'writer' },
        { name: 'reviewing', worker: 'checker', buffer: 20 },
        { name: 'publishing', worker: 'shipper' },
        { name: 'published' },
      ],
    },
    ...(o.two ? [{ name: 'support', stations: [{ name: 'triaging', worker: 'sorter' }, { name: 'resolved' }] }] : []),
  ],
  workers: [{ name: 'writer' }, { name: 'checker' }, { name: 'shipper' }, { name: 'sorter' }, { name: 'manager' }],
  workflows: [
    {
      name: 'draft',
      steps: [
        { name: 'write', actor: 'agent' },
        { name: 'lint', actor: 'script', ...(o.back ? { on: { failed: 'write' } } : {}) },
      ],
    },
    {
      name: 'review',
      steps: [
        { name: 'check', actor: 'script' },
        { name: 'read', actor: 'maya' },
      ],
    },
    {
      name: 'publish',
      steps: [
        { name: 'push', actor: 'script' },
        { name: 'confirm', actor: 'script' },
      ],
    },
    { name: 'triage', steps: [{ name: 'sort', actor: 'script' }] },
    { name: 'fix', steps: [{ name: 'fix', actor: 'maya' }] },
  ],
  routings: [
    ...['post', 'memo'].map((kind) => ({
      kind,
      version: 1,
      operations: [
        { at: 'drafting', run: 'draft' },
        { at: 'reviewing', run: 'review', ...(o.back ? { on: { rejected: 'drafting' } } : {}) },
        { at: 'publishing', run: 'publish', ...(o.back ? { on: { failed: 'reviewing', broken: 'drafting' } } : {}) },
        { at: 'published' },
      ],
    })),
    ...(o.two
      ? [{ kind: 'ticket', version: 1, operations: [{ at: 'triaging', run: 'triage' }, { at: 'resolved' }] }]
      : []),
  ],
  hold: { worker: 'manager', run: 'fix' },
  hooks: { perform: [process.execPath, 'STEP'], check: [], parts: [] },
  events: [],
});

// Does one step. An agent's or a script's step ends as the test's script.json says for it (done, with a
// note, when it says nothing); anyone else's step is not done yet. A work that has a `hang-<name>` file
// beside the folder stays at its `check` step until `release-<name>` is there.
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
  const finish = () => {
    fs.mkdirSync(state, { recursive: true });
    const id = traveler.key + '/' + step.name;
    fs.appendFileSync(path.join(state, 'ran.log'), id + '\\n');
    const n = fs.readFileSync(path.join(state, 'ran.log'), 'utf8').split('\\n').filter((l) => l === id).length - 1;
    let script = {};
    try { script = JSON.parse(fs.readFileSync(path.join(state, 'script.json'), 'utf8')); } catch (e) {}
    const out = (script[id] || [])[n] || {};
    process.stdout.write(JSON.stringify({ verdict: out.verdict || 'done', note: out.note || step.name + ' ended' }));
  };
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
"$H" work --url "http://127.0.0.1:$(cat plant.db.port)" --name test --free writer=5 --free checker=5 --free shipper=5 --free sorter=2 --free manager=1
`;

function makeFolder(o: Opts = {}, script: Record<string, unknown> = {}): { dir: string; state: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'foreman-360a-'));
  const state = dir + '-state';
  fs.mkdirSync(state, { recursive: true });
  const factory = JSON.parse(JSON.stringify(FACTORY(dir, o)).replace('"STEP"', JSON.stringify(path.join(dir, 'step.js'))));
  fs.writeFileSync(path.join(dir, 'factory.json'), JSON.stringify(factory, null, 2));
  fs.writeFileSync(path.join(dir, 'step.js'), STEP_JS);
  fs.writeFileSync(path.join(dir, 'up'), UP, { mode: 0o755 });
  fs.writeFileSync(path.join(state, 'script.json'), JSON.stringify(script));
  return { dir, state };
}

// Everything in the folder but the factory's own database and the work it keeps, as it is.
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

// What the factory keeps of each work, as the factory itself says it.
// The factory moves a finished work on to the next station a moment after the board already shows it
// done. "Nothing on the board changes a work" is only checkable once the factory has stopped moving
// them: wait until the works have not changed for several seconds.
async function settled(dir: string): Promise<string> {
  let last = '';
  let since = Date.now();
  await expect
    .poll(
      async () => {
        const now = await travelers(dir);
        if (now !== last) {
          last = now;
          since = Date.now();
        }
        return Date.now() - since >= 4_000;
      },
      { message: 'the factory has stopped moving the works', timeout: 60_000, intervals: [500] },
    )
    .toBe(true);
  return last;
}

async function travelers(dir: string): Promise<string> {
  const port = fs.readFileSync(path.join(dir, 'plant.db.port'), 'utf8').trim();
  const r = await fetch(`http://127.0.0.1:${port}/travelers`);
  return JSON.stringify(await r.json());
}

// ---- looking at the board ------------------------------------------------------------------------

type Box = { x: number; y: number; width: number; height: number };
const cx = (b: Box) => b.x + b.width / 2;
const cy = (b: Box) => b.y + b.height / 2;

// The words alone on an element: a station's name, a line's name, a person's name.
const word = (w: string): Locator => page.getByText(new RegExp(`^\\s*${w}\\s*$`, 'i'));

async function box(loc: Locator, what: string): Promise<Box> {
  const l = loc.first();
  await expect(l, `${what} is on the screen`).toBeVisible();
  const b = await l.boundingBox();
  expect(b, `${what} has a place on the screen`).not.toBeNull();
  return b!;
}

async function boxes(names: string[]): Promise<Record<string, Box>> {
  const out: Record<string, Box> = {};
  for (const n of names) out[n] = await box(word(n), n);
  return out;
}

type Card = {
  left: number; top: number; right: number; bottom: number; width: number; height: number;
  text: string; sig: string; look: string[]; clipped: boolean; minContrast: number;
  nameSize: number; nameContrast: number; fits: boolean;
};
// The cards of the works named, each with what must be on it to be that work's card.
async function cards(must: Record<string, string[]>): Promise<Record<string, Card | null>> {
  return await page.evaluate((m) => (window as any).__h.probe(m), must);
}
const stateOf = (c: Card) => (/waiting on/.test(c.text) ? 'waiting' : /working/.test(c.text) ? 'working' : /\bdone\b/.test(c.text) ? 'done' : 'none');
// The station whose name sits nearest above the middle of this card.
function columnOf(c: Card, stations: Record<string, Box>): string {
  const mid = (c.left + c.right) / 2;
  return Object.entries(stations).sort((a, b) => Math.abs(cx(a[1]) - mid) - Math.abs(cx(b[1]) - mid))[0][0];
}
// Half the room one station has across: how far from its name a thing can sit and still be in its column.
function half(stations: Record<string, Box>, name: string, among: string[]): number {
  const xs = among.map((n) => cx(stations[n])).sort((a, b) => a - b);
  const mine = cx(stations[name]);
  const gaps = xs.filter((x) => x !== mine).map((x) => Math.abs(x - mine));
  return Math.min(...gaps) / 2;
}

async function waitsFor(names: string[]) {
  await expect
    .poll(async () => (await say('waiting')).toLowerCase(), { message: `${names.join(', ')} wait on the owner`, timeout: 40_000, intervals: [300, 500, 1000] })
    .toEqual(expect.stringMatching(new RegExp(names.map((n) => `(?=[\\s\\S]*${n})`).join(''))));
}

// ---- the stages ----------------------------------------------------------------------------------

test('interview-360a9229: stage 1 rail-and-columns', async () => {
  test.setTimeout(120_000);

  // With no folder open the screen tells the owner to open a factory folder.
  const empty = await screen();
  expect(empty, 'the owner is told to open a factory folder').toMatch(/open a factory folder/);
  await noControls();

  const { dir } = makeFolder({ two: true });
  await say('open_folder', { path: dir });
  await say('order_work', { kind: 'post', name: 'harbor', about: 'why harbors' });
  await waitsFor(['harbor']);
  await screen();
  await noControls();

  // The lines are one rail running left to right: the stations in order, along one row.
  const names = ['drafting', 'reviewing', 'publishing', 'published', 'triaging', 'resolved'];
  const st = await boxes(names);
  for (let i = 1; i < names.length; i++) {
    expect(cx(st[names[i]]), `${names[i]} is to the right of ${names[i - 1]}`).toBeGreaterThan(cx(st[names[i - 1]]) + 10);
    expect(Math.abs(cy(st[names[i]]) - cy(st[names[0]])), `${names[i]} is on the same rail as ${names[0]}`).toBeLessThan(30);
  }

  // A dot for each station.
  const dotLocs = await page.locator('svg circle, svg ellipse, [class*="dot" i]').all();
  const dots: Box[] = [];
  for (const d of dotLocs) {
    const b = await d.boundingBox();
    if (b && b.width > 0 && b.height > 0) dots.push(b);
  }
  expect(dots.length, 'there is a dot for each station').toBeGreaterThanOrEqual(names.length);
  for (const n of names) {
    const near = dots.filter((d) => Math.abs(cx(d) - cx(st[n])) <= half(st, n, names) && Math.abs(cy(d) - cy(st[n])) <= 80);
    expect(near.length, `${n} has its dot`).toBeGreaterThanOrEqual(1);
  }

  // The line's name is over its group of stations.
  const lines = await boxes(['content', 'support']);
  expect(cy(lines.content), "content's name is over its stations").toBeLessThan(st.drafting.y);
  expect(cx(lines.content), "content's name is over its group").toBeGreaterThanOrEqual(st.drafting.x);
  expect(cx(lines.content), "content's name is over its group").toBeLessThanOrEqual(st.published.x + st.published.width);
  expect(cy(lines.support), "support's name is over its stations").toBeLessThan(st.triaging.y);
  expect(cx(lines.support), "support's name is over its group").toBeGreaterThanOrEqual(st.triaging.x);
  expect(cx(lines.support), "support's name is over its group").toBeLessThanOrEqual(st.resolved.x + st.resolved.width);

  // Under each station is a column, and the station shows who does it.
  const who: Record<string, string> = { drafting: 'writer', reviewing: 'checker', publishing: 'shipper', triaging: 'sorter' };
  for (const [station, worker] of Object.entries(who)) {
    const w = await box(word(worker), `${worker}, who does ${station}`);
    expect(Math.abs(cx(w) - cx(st[station])), `${worker} is in the column of ${station}`).toBeLessThanOrEqual(half(st, station, names));
    expect(w.y, `${worker} is with ${station}, not above it`).toBeGreaterThanOrEqual(st[station].y - 40);
  }

  // The work waiting for the owner is a card in the column of the station it is at: under the rail.
  const c = (await cards({ harbor: ['post'] })).harbor;
  expect(c, "harbor's card is there").not.toBeNull();
  expect(columnOf(c!, st), 'harbor is in the column of reviewing').toBe('reviewing');
  expect(c!.top, 'the card is under its station').toBeGreaterThan(st.reviewing.y);

  // The steps inside a station are there, under it, but lighter than the cards.
  const steps: Record<string, string[]> = { drafting: ['write', 'lint'], reviewing: ['check', 'read'] };
  const cardLook = await page.evaluate(() => {
    const all = [...document.body.querySelectorAll('*')];
    const el = all.find((e) => [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim().toLowerCase() === 'harbor')!;
    return (window as any).__h.styleOf(el);
  });
  // The steps are folded away until the owner opens a station: open them all, in the page itself.
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
  for (const [station, list] of Object.entries(steps)) {
    for (const s of list) {
      const loc = word(s).first();
      const b = await box(loc, `step ${s}`);
      expect(Math.abs(cx(b) - cx(st[station])), `step ${s} is in the column of ${station}`).toBeLessThanOrEqual(half(st, station, names));
      expect(b.y, `step ${s} is under ${station}`).toBeGreaterThan(st[station].y);
      const look = await loc.evaluate((el) => (window as any).__h.styleOf(el));
      const lighter = look.size < cardLook.size || look.contrast < cardLook.contrast || look.opacity < cardLook.opacity;
      expect(lighter, `step ${s} is lighter than the card's name`).toBe(true);
    }
  }
});

test('interview-360a9229: stage 2 work-cards', async () => {
  test.setTimeout(300_000);
  const { dir, state } = makeFolder();
  const before = snapshot(dir);
  await say('open_folder', { path: dir });
  fs.writeFileSync(path.join(state, 'hang-slow'), '');
  try {
    // slow is working at reviewing; mike and bravo wait on the owner there, mike first and then bravo.
    await say('order_work', { kind: 'post', name: 'slow', about: 'the slow one' });
    await say('order_work', { kind: 'memo', name: 'mike', about: 'a memo' });
    await say('order_work', { kind: 'post', name: 'bravo', about: 'the next one' });
    await waitsFor(['mike', 'bravo']);
    const names = ['drafting', 'reviewing', 'publishing', 'published'];
    await expect
      .poll(
        async () => {
          await screen();
          const slow = (await cards({ slow: ['post'] })).slow;
          return slow && stateOf(slow) === 'working' ? columnOf(slow, await boxes(names)) : 'not yet';
        },
        { message: 'slow is a working card at reviewing', timeout: 40_000, intervals: [500, 1000] },
      )
      .toBe('reviewing');
    const st = await boxes(names);
    const c = await cards({ slow: ['post'], mike: ['memo'], bravo: ['post'] });
    const slow = c.slow!, mike = c.mike!, bravo = c.bravo!;
    expect(slow && mike && bravo, 'each work is a card').toBeTruthy();

    // Each card shows the work's name, its kind, and its state in a word; a waiting card says who.
    expect(stateOf(slow), 'slow says working').toBe('working');
    expect(stateOf(mike), 'mike says waiting').toBe('waiting');
    expect(mike.text, 'mike says its kind').toContain('memo');
    expect(bravo.text, 'bravo says its kind').toContain('post');
    expect(mike.text, 'a card waiting on a person says who').toContain('waiting on maya');
    expect(bravo.text).toContain('waiting on maya');
    for (const k of [slow, mike, bravo]) expect(columnOf(k, st), 'a card is in the column of the station it is at').toBe('reviewing');

    // In a column the cards waiting on a person come first, then the rest, the oldest first.
    // slow is the oldest of the three, and it comes last.
    expect(mike.top, 'mike, waiting and older, is above bravo').toBeLessThan(bravo.top);
    expect(bravo.top, 'a waiting card is above one that is working, though that one is older').toBeLessThan(slow.top);

    // The waiting card stands out from the one working.
    expect(mike.sig, 'a card waiting on a person looks unlike one working').not.toBe(slow.sig);
    expect(mike.sig).toBe(bravo.sig);

    // Seven works are done. The done ones go to the last column: the latest three, and a count of the rest.
    const seven = ['ant', 'bee', 'cat', 'dog', 'eel', 'fox', 'gnu'];
    for (const n of seven) {
      await say('order_work', { kind: 'post', name: n, about: 'to be done' });
      await waitsFor([n]);
      await say('yes', { name: n });
    }
    await expect
      .poll(
        async () => {
          await screen();
          const g = (await cards({ gnu: ['post'] })).gnu;
          return g ? stateOf(g) : 'not yet';
        },
        { message: 'gnu is done', timeout: 60_000, intervals: [500, 1000] },
      )
      .toBe('done');
    const shown = ['eel', 'fox', 'gnu'];
    const done = await cards(Object.fromEntries([...seven].map((n) => [n, ['post']])));
    for (const n of shown) {
      const k = done[n];
      expect(k, `${n}, one of the latest three, is a card`).not.toBeNull();
      expect(stateOf(k!), `${n} says done`).toBe('done');
      expect(columnOf(k!, st), `${n} is in the last column`).toBe('published');
    }
    for (const n of ['ant', 'bee', 'cat', 'dog']) {
      expect(done[n], `${n}, older than the latest three, is not shown`).toBeNull();
    }
    for (let i = 1; i < shown.length; i++) {
      expect(done[shown[i]]!.top, `${shown[i]} comes after ${shown[i - 1]}, oldest first`).toBeGreaterThan(done[shown[i - 1]]!.top);
    }
    expect(done.gnu!.sig, 'a done card looks unlike one waiting').not.toBe(mike.sig);
    expect(done.gnu!.sig, 'a done card looks unlike one working').not.toBe(slow.sig);
    const waitingColours = new Set(mike.look);
    expect(done.gnu!.look.some((l) => !waitingColours.has(l)), 'done has a colour of its own').toBe(true);
    // A count says how many more there are.
    const countLoc = page.getByText(/(^|\D)4(\D|$)/);
    let counted = false;
    for (const l of await countLoc.all()) {
      const b = await l.boundingBox();
      if (b && Math.abs(cx(b) - cx(st.published)) <= half(st, 'published', names)) counted = true;
    }
    expect(counted, 'the last column says 4 more are done').toBe(true);

    // Nothing on the board changes a work: it has no control, and clicking a card changes nothing.
    await screen();
    await noControls();
    const kept = await settled(dir);
    for (const k of Object.values(await cards({ slow: ['post'], mike: ['memo'], bravo: ['post'], gnu: ['post'] }))) {
      await page.mouse.click((k!.left + k!.right) / 2, (k!.top + k!.bottom) / 2);
    }
    await screen();
    expect(await travelers(dir), 'clicking the cards changed no work').toBe(kept);
    expect(snapshot(dir), 'nothing in the folder is rewritten').toEqual(before);
  } finally {
    fs.writeFileSync(path.join(state, 'release-slow'), '');
  }
});

test('interview-360a9229: stage 3 send-backs-on-rail', async () => {
  test.setTimeout(120_000);
  const names = ['drafting', 'reviewing', 'publishing', 'published'];

  // Where the line sends work back, the rail shows each, each on the stretch between its two stations.
  const { dir } = makeFolder({ back: true });
  const before = snapshot(dir);
  await say('open_folder', { path: dir });
  await screen();
  const st = await boxes(names);
  const marks: Record<string, [string, string]> = {
    rejected: ['reviewing', 'drafting'],
    failed: ['publishing', 'reviewing'],
    broken: ['publishing', 'drafting'],
  };
  const seen: Record<string, Box> = {};
  for (const [w, [from, to]] of Object.entries(marks)) {
    const marksOfWord = page.getByText(new RegExp(w, 'i'));
    expect(await marksOfWord.count(), `the rail shows ${w} once`).toBe(1);
    const b = await box(marksOfWord, `the send-back ${w}`);
    const lo = Math.min(cx(st[from]), cx(st[to])) - 5;
    const hi = Math.max(cx(st[from]), cx(st[to])) + 5;
    expect(cx(b), `${w} sits between ${to} and ${from}`).toBeGreaterThanOrEqual(lo);
    expect(cx(b), `${w} sits between ${to} and ${from}`).toBeLessThanOrEqual(hi);
    expect(b.height, `${w} can be read`).toBeGreaterThanOrEqual(8);
    expect(b.width, `${w} can be read`).toBeGreaterThanOrEqual(20);
    seen[w] = b;
  }
  // Several send-backs on one rail do not pile on top of each other.
  const ws = Object.keys(seen);
  for (let i = 0; i < ws.length; i++) {
    for (let j = i + 1; j < ws.length; j++) {
      const a = seen[ws[i]], b = seen[ws[j]];
      const apart = a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
      expect(apart, `${ws[i]} and ${ws[j]} do not lie on top of each other`).toBe(true);
    }
  }
  // The step that sends work back to a step of its own station (lint, on failed) is not a send-back to an earlier station.
  await noControls();
  expect(snapshot(dir), 'nothing in the folder is rewritten').toEqual(before);

  // Where the factory's own line says nothing of it, the rail shows no send-back.
  const plain = makeFolder({});
  await say('open_folder', { path: plain.dir });
  const text = await screen();
  for (const n of names) expect(text, `the screen shows ${n}`).toContain(n);
  for (const w of Object.keys(marks)) expect(text, `no ${w}: the line does not say so`).not.toContain(w);
  await noControls();
});

test('interview-360a9229: stage 4 hold-and-crowd', async () => {
  test.setTimeout(300_000);
  const { dir } = makeFolder(
    {},
    {
      'kiln/push': [{ verdict: 'broken', note: 'the server refused the upload' }],
      'lilac/push': [{ verdict: 'broken', note: 'the disk was full' }],
    },
  );
  await say('open_folder', { path: dir });

  // Two works are stopped at the hold; eight wait at reviewing.
  for (const n of ['kiln', 'lilac']) {
    await say('order_work', { kind: 'post', name: n, about: 'to be stopped' });
    await waitsFor([n]);
    await say('yes', { name: n });
  }
  const eight = ['amber', 'birch', 'cedar', 'daisy', 'elder', 'fennel', 'grove', 'hazel'];
  for (const n of eight) await say('order_work', { kind: 'post', name: n, about: 'one of eight' });
  await waitsFor(eight);
  const why: Record<string, string> = { kiln: 'the server refused the upload', lilac: 'the disk was full' };
  await expect
    .poll(async () => (await screen()).includes(why.kiln) && (await screen()).includes(why.lilac), {
      message: 'the hold shows why each is stopped',
      timeout: 40_000,
      intervals: [500, 1000],
    })
    .toBe(true);

  const names = ['drafting', 'reviewing', 'publishing', 'published'];
  for (const size of [{ width: 1280, height: 800 }, { width: 1024, height: 700 }]) {
    await page.setViewportSize(size);
    await screen();
    const at = `at ${size.width} px`;
    const st = await boxes(names);

    // The hold fits the window without scrolling sideways.
    const s = await page.evaluate(() => (window as any).__h.sideways());
    expect(s.scroll, `the page does not scroll sideways ${at}`).toBeLessThanOrEqual(s.client);
    expect(s.body, `the page does not scroll sideways ${at}`).toBeLessThanOrEqual(s.client);

    // Eight works waiting at one station stack in that column, each card readable.
    // More than five cards in a column are one line each, with no kind. Every line says the same thing, so the
    // state is written once, in a line at the top of the station, and not on each line.
    const c = await cards(Object.fromEntries(eight.map((n) => [n, [] as string[]])));
    let last: Card | null = null;
    for (const n of eight) {
      const k = c[n];
      expect(k, `${n} is a card ${at}`).not.toBeNull();
      expect(columnOf(k!, st), `${n} is in the column of reviewing ${at}`).toBe('reviewing');
      expect(k!.height, `${n} can be read ${at}`).toBeGreaterThan(14);
      expect(k!.clipped, `${n} is not cut off ${at}`).toBe(false);
      expect(k!.fits, `${n} is inside the window ${at}`).toBe(true);
      if (last) expect(k!.top, `${n} stacks under the one before it, not over it ${at}`).toBeGreaterThanOrEqual(last.bottom - 1);
      last = k!;
    }

    const shared = page.getByText(/^\s*all waiting on /i);
    await expect(shared, `the station says once that all are waiting ${at}`).toHaveCount(1);
    const sb = (await shared.first().boundingBox())!;
    expect(Math.abs(cx(sb) - cx(st.reviewing)), `that line is in the column of reviewing ${at}`).toBeLessThanOrEqual(half(st, 'reviewing', names));
    expect(sb.y + sb.height, `that line is at the top of the station ${at}`).toBeLessThanOrEqual(c[eight[0]]!.top + 1);

    // The hold sits apart from the line, with the works stopped in it and why each is stopped.
    const held = await cards({ kiln: [why.kiln], lilac: [why.lilac] });
    const lineBottom = Math.max(...eight.map((n) => c[n]!.bottom));
    const stationsRight = Math.max(...names.map((n) => st[n].x + st[n].width));
    for (const n of ['kiln', 'lilac']) {
      const k = held[n];
      expect(k, `${n} is shown stopped, with why ${at}`).not.toBeNull();
      expect(k!.text, `${n} is a post ${at}`).toContain('post');
      const apart = k!.top >= lineBottom || k!.left >= stationsRight;
      expect(apart, `${n} sits apart from the line ${at}`).toBe(true);
      expect(k!.clipped, `${n} is not cut off ${at}`).toBe(false);
      expect(k!.fits, `${n} is inside the window ${at}`).toBe(true);
      expect(await word(n).count(), `${n} is shown once: at the hold, not in a column ${at}`).toBe(1);
    }
  }
  await noControls();
});

test('interview-360a9229: stage 5 board-stays-current', async () => {
  test.setTimeout(240_000);
  const { dir } = makeFolder({}, { 'kiln/push': [{ verdict: 'broken', note: 'the server refused the upload' }] });
  const before = snapshot(dir);
  await say('open_folder', { path: dir });
  await screen();
  const body = page.locator('body');

  // The owner looks at the screen and does not reload it: it shows each change within a few seconds.
  const SOON = { timeout: 9_000 };
  await say('order_work', { kind: 'post', name: 'harbor', about: 'why harbors' });
  await expect(body, 'a work ordered shows up').toContainText(/harbor/i, SOON);
  await expect(body, 'a work waiting on a person shows it').toContainText(/waiting on maya/i, SOON);
  await say('yes', { name: 'harbor' });
  await expect(body, 'a work that ends its step and moves on shows it: done').toContainText(/\bdone\b/i, SOON);
  await say('order_work', { kind: 'post', name: 'kiln', about: 'to be stopped' });
  await expect(body).toContainText(/kiln/i, SOON);
  await waitsFor(['kiln']);
  await say('yes', { name: 'kiln' });
  await expect(body, 'a work stopped at the hold shows why').toContainText(/the server refused the upload/i, SOON);
  await noControls();

  // It follows the computer's colour setting, light or dark, and reads well in both.
  const lum: Record<string, number> = {};
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await screen();
    lum[scheme] = await page.evaluate(() => (window as any).__h.pageLum());
    const c = await cards({ harbor: ['post'], kiln: ['the server refused the upload'] });
    for (const [n, k] of Object.entries(c)) {
      expect(k, `${n} is shown in ${scheme}`).not.toBeNull();
      expect(k!.minContrast, `the words on ${n}'s card can be read in ${scheme}`).toBeGreaterThanOrEqual(3);
    }
    for (const n of ['drafting', 'reviewing', 'published']) {
      const contrast = await word(n).first().evaluate((el) => (window as any).__h.styleOf(el).contrast);
      expect(contrast, `${n} can be read in ${scheme}`).toBeGreaterThanOrEqual(3);
    }
  }
  expect(lum.light, 'in light the screen is light').toBeGreaterThan(0.5);
  expect(lum.dark, 'in dark the screen is dark').toBeLessThan(0.2);
  await page.emulateMedia({ colorScheme: null });

  // It says few words: none of the old lists of lines, workers, workflows and kinds.
  const text = await screen();
  for (const old of ['the factory', 'workers', 'workflow', 'kind of work', 'sent back from', 'goes back to', 'who does it', 'nothing is on the line']) {
    expect(text, `the screen no longer says "${old}"`).not.toContain(old);
  }

  // It is still view only: no button, field or link, and nothing in the opened folder is rewritten.
  await noControls();
  const html = await (await page.request.get('/screen')).text();
  expect(html, 'the page has no form').not.toMatch(/<form[\s>]/i);
  expect(html, 'the page has no button').not.toMatch(/<button[\s>]/i);
  expect(html, 'the page has no field').not.toMatch(/<(input|select|textarea)[\s>]/i);
  expect(html, 'the page has no link').not.toMatch(/<a[\s>]/i);
  // The factory moves the last work on a moment after the board shows it: look only once the works stand still.
  const kept = await settled(dir);
  await screen();
  expect(await travelers(dir), 'looking at the screen changes no work').toBe(kept);
  expect(snapshot(dir), 'nothing in the folder is rewritten').toEqual(before);
});
