// The journey interview-6aa71f6c, one test per stage, named "interview-5f53a4f7: stage N <id>".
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

type Shape = { lines: unknown[]; workflows: unknown[]; routings: unknown[] };

const FACTORY = (shape: Shape) => ({
  lines: shape.lines,
  workers: [{ name: 'writer' }, { name: 'checker' }, { name: 'shipper' }, { name: 'sorter' }, { name: 'manager' }],
  workflows: [...shape.workflows, { name: 'fix', steps: [{ name: 'fix', actor: 'maya' }] }],
  routings: shape.routings,
  hold: { worker: 'manager', run: 'fix' },
  hooks: { perform: [process.execPath, 'STEP'], check: [], parts: [] },
  events: [],
});

// Does one step: a script's or an agent's step ends as the test's script.json says for it (done when it
// says nothing); anyone else's step is not done yet. A work that has a `hang-<step>-<name>` file beside the
// folder stays at that step until `release-<name>` is there.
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
    let script = {};
    try { script = JSON.parse(fs.readFileSync(path.join(state, 'script.json'), 'utf8')); } catch (e) {}
    const out = script[traveler.key + '/' + step.name] || {};
    process.stdout.write(JSON.stringify({ verdict: out.verdict || 'done', note: out.note || step.name + ' ended' }));
  };
  if (fs.existsSync(path.join(state, 'hang-' + step.name + '-' + traveler.key))) {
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
"$H" work --url "http://127.0.0.1:$(cat plant.db.port)" --name test --free writer=5 --free checker=5 --free shipper=5 --free sorter=5 --free manager=1
`;

function makeFolder(shape: Shape, script: Record<string, unknown> = {}): { dir: string; state: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'foreman-6aa7-'));
  const state = dir + '-state';
  fs.mkdirSync(state, { recursive: true });
  const factory = JSON.parse(JSON.stringify(FACTORY(shape)).replace('"STEP"', JSON.stringify(path.join(dir, 'step.js'))));
  fs.writeFileSync(path.join(dir, 'factory.json'), JSON.stringify(factory, null, 2));
  fs.writeFileSync(path.join(dir, 'step.js'), STEP_JS);
  fs.writeFileSync(path.join(dir, 'up'), UP, { mode: 0o755 });
  fs.writeFileSync(path.join(state, 'script.json'), JSON.stringify(script));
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

// The factory moves a finished work on to the next station a moment after the board already shows
// it done. "Nothing on the board changes a work" is only checkable once the factory has stopped
// moving them: wait until the works have not changed for several seconds.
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

async function waitsFor(names: string[]) {
  await expect
    .poll(async () => (await say('waiting')).toLowerCase(), { message: `${names.join(', ')} wait on the owner`, timeout: 60_000, intervals: [300, 500, 1000] })
    .toEqual(expect.stringMatching(new RegExp(names.map((n) => `(?=[\\s\\S]*${n})`).join(''))));
}

// ---- looking at the board ------------------------------------------------------------------------

type Box = { x: number; y: number; width: number; height: number };
const cx = (b: Box) => b.x + b.width / 2;
const word = (w: string): Locator => page.getByText(new RegExp(`^\\s*${w}\\s*$`, 'i'));

async function box(w: string): Promise<Box> {
  await expect(word(w).first(), `${w} is on the screen`).toBeVisible();
  const b = await word(w).first().boundingBox();
  expect(b, `${w} has a place`).not.toBeNull();
  return b!;
}
async function boxes(names: string[]): Promise<Record<string, Box>> {
  const out: Record<string, Box> = {};
  for (const n of names) out[n] = await box(n);
  return out;
}

type Card = { left: number; top: number; right: number; bottom: number; text: string };
// The card of each work named: the smallest part of the page around its name that holds its kind and
// none of the other works' names.
async function cards(names: string[], kind: string): Promise<Record<string, Card | null>> {
  return await page.evaluate(
    ({ names, kind }) => {
      const own = (e: Element) =>
        [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim().toLowerCase();
      const flat = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
      const all = [...document.body.querySelectorAll('*')];
      const out: Record<string, any> = {};
      for (const name of names) {
        const el = all.find((e) => own(e) === name);
        out[name] = null;
        if (!el) continue;
        const others = names.filter((x) => x !== name);
        for (let n: Element | null = el; n && n !== document.body; n = n.parentElement) {
          const t = flat(n.textContent || '');
          if (others.some((o) => t.includes(o))) break;
          if (t.includes(kind)) {
            const r = n.getBoundingClientRect();
            out[name] = { left: r.left, top: r.top, right: r.right, bottom: r.bottom, text: t };
            break;
          }
        }
      }
      return out;
    },
    { names, kind },
  );
}
const stateOf = (c: Card) =>
  /waiting on/.test(c.text) ? 'waiting' : /working/.test(c.text) ? 'working' : /\bdone\b/.test(c.text) ? 'done' : 'none';
function columnOf(c: { left: number; right: number }, stations: Record<string, Box>): string {
  const mid = (c.left + c.right) / 2;
  return Object.entries(stations).sort((a, b) => Math.abs(cx(a[1]) - mid) - Math.abs(cx(b[1]) - mid))[0][0];
}

// ---- the stages ----------------------------------------------------------------------------------

type Line = {
  top: number;
  bottom: number;
  left: number;
  right: number;
  height: number;
  nameHeight: number;
  rows: number;
  text: string;
  colours: string[];
  clipped: boolean;
  dots: boolean;
  titles: string[];
};

// Everything a person sees of each work's line, taken from one drawing of the page. `clipped` is true
// when the name's whole text does not fit inside what is shown of it; `dots` when what cuts it ends in
// three dots (text-overflow: ellipsis).
async function look(names: string[], stations: string[]) {
  return await page.evaluate(
    ({ names, stations }) => {
      const own = (e: Element) =>
        [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim().toLowerCase();
      const flat = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
      const all = [...document.body.querySelectorAll('*')];
      const lines: Record<string, any> = {};
      for (const name of names) {
        lines[name] = null;
        const el = all.find((e) => own(e) === name);
        if (!el) continue;
        const others = names.filter((x) => x !== name);
        let card: Element = el;
        while (card.parentElement && card.parentElement !== document.body) {
          const t = flat(card.parentElement.textContent || '');
          if (others.some((o) => t.includes(o))) break;
          card = card.parentElement;
        }
        const r = card.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(el);
        const tr = range.getBoundingClientRect();
        let limit = r.right;
        let dots = false;
        for (let n: Element | null = el; n && n !== card.parentElement; n = n.parentElement) {
          const s = getComputedStyle(n);
          if (s.overflowX !== 'visible' || s.overflow !== 'visible') {
            limit = Math.min(limit, n.getBoundingClientRect().right);
            if (s.textOverflow === 'ellipsis') dots = true;
          }
        }
        const colours = new Set<string>();
        const parts = [card, ...card.querySelectorAll('*')];
        for (const e of parts) {
          const s = getComputedStyle(e);
          for (const c of [s.color, s.backgroundColor, s.borderTopColor, s.borderLeftColor]) {
            if (c && c !== 'rgba(0, 0, 0, 0)') colours.add(c);
          }
        }
        const titles = parts
          .map((e) => (e.getAttribute('title') || e.getAttribute('aria-label') || '').trim().toLowerCase())
          .filter((t) => t !== '');
        lines[name] = {
          top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height,
          nameHeight: el.getBoundingClientRect().height,
          rows: new Set([...range.getClientRects()].filter((q) => q.width > 0).map((q) => Math.round(q.top))).size,
          text: flat(card.textContent || ''),
          colours: [...colours],
          clipped: tr.width > 0 && tr.right > limit + 1,
          dots,
          titles,
        };
      }
      const places: Record<string, any> = {};
      for (const s of stations) {
        const el = all.find((e) => own(e) === s && e.children.length === 0);
        if (el) {
          const b = el.getBoundingClientRect();
          places[s] = { x: b.left, y: b.top, width: b.width, height: b.height };
        }
      }
      return { lines, places };
    },
    { names, stations },
  );
}

// The small texts on the page that say a state, with where they sit.
async function sayings(pattern: string) {
  return await page.evaluate((pattern) => {
    const re = new RegExp(pattern, 'i');
    const own = (e: Element) =>
      [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim();
    return [...document.body.querySelectorAll('*')]
      .filter((e) => re.test(own(e)))
      .map((e) => {
        const b = e.getBoundingClientRect();
        return { text: own(e).toLowerCase(), left: b.left, right: b.right, top: b.top, bottom: b.bottom };
      });
  }, pattern);
}

async function countOf(name: string): Promise<number> {
  return await page.evaluate((name) => {
    const own = (e: Element) =>
      [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim().toLowerCase();
    return [...document.body.querySelectorAll('*')].filter((e) => own(e) === name).length;
  }, name);
}

const EIGHT = ['drafting', 'reviewing', 'checking', 'packing', 'labelling', 'shipping', 'sending', 'published'];
const WORDS = [
  'amber', 'basalt', 'cobalt', 'dune', 'ember', 'fjord', 'garnet', 'harbor',
  'indigo', 'jasper', 'kelp', 'lagoon', 'mica', 'nickel', 'onyx', 'pearl',
];

// A line of eight stations; sixteen works wait on the owner at the second one.
function eightStations() {
  return makeFolder({
    lines: [
      {
        name: 'content',
        stations: [
          { name: 'drafting', worker: 'writer' },
          { name: 'reviewing', worker: 'checker', buffer: 20 },
          { name: 'checking', worker: 'shipper' },
          { name: 'packing', worker: 'shipper' },
          { name: 'labelling', worker: 'shipper' },
          { name: 'shipping', worker: 'shipper' },
          { name: 'sending', worker: 'shipper' },
          { name: 'published' },
        ],
      },
    ],
    workflows: [
      { name: 'draft', steps: [{ name: 'sketch', actor: 'script' }] },
      { name: 'review', steps: [{ name: 'read', actor: 'maya' }] },
      { name: 'pass', steps: [{ name: 'pass', actor: 'script' }] },
    ],
    routings: [
      {
        kind: 'post',
        version: 1,
        operations: [
          { at: 'drafting', run: 'draft' },
          { at: 'reviewing', run: 'review' },
          { at: 'checking', run: 'pass' },
          { at: 'packing', run: 'pass' },
          { at: 'labelling', run: 'pass' },
          { at: 'shipping', run: 'pass' },
          { at: 'sending', run: 'pass' },
          { at: 'published' },
        ],
      },
    ],
  });
}

async function crowdOfSixteen(names: string[]) {
  const { dir } = eightStations();
  const before = snapshot(dir);
  await say('open_folder', { path: dir });
  for (const n of names) await say('order_work', { kind: 'post', name: n, about: 'one of sixteen' });
  await waitsFor(names);
  await page.setViewportSize({ width: 1280, height: 900 });
  let seen = await look(names, EIGHT);
  await expect
    .poll(
      async () => {
        await screen();
        seen = await look(names, EIGHT);
        return names.every((n) => seen.lines[n] !== null) && EIGHT.every((s) => seen.places[s]) ? 'drawn' : 'not yet';
      },
      { message: 'every work is on the board', timeout: 60_000, intervals: [500, 1000] },
    )
    .toBe('drawn');
  return { dir, before, seen };
}

function stationOf(l: { left: number; right: number }, places: Record<string, Box>): string {
  return columnOf(l, places);
}

test('interview-6aa71f6c: stage 1 names-readable', async () => {
  test.setTimeout(300_000);
  const { dir, before, seen } = await crowdOfSixteen(WORDS);

  // Sixteen works wait at one station, one line each.
  for (const n of WORDS) {
    const l = seen.lines[n] as Line;
    expect(stationOf(l, seen.places as Record<string, Box>), `${n} is at reviewing`).toBe('reviewing');
    expect(l.rows, `${n} is on one line`).toBe(1);
    expect(l.height, `${n} is one line high`).toBeLessThanOrEqual(l.nameHeight * 2.5);
  }

  // Every one of the sixteen names can be read whole, and told apart from the others.
  for (const n of WORDS) {
    const l = seen.lines[n] as Line;
    expect(l.clipped, `${n} is shown whole, not cut`).toBe(false);
    expect(l.text, `${n} is on its line`).toContain(n);
  }
  expect(new Set(WORDS.filter((n) => seen.lines[n] !== null)).size, 'sixteen names that differ').toBe(16);

  // A name that is cut ends in three dots.
  for (const n of WORDS) {
    const l = seen.lines[n] as Line;
    if (l.clipped) expect(l.dots, `${n}, if cut, is cut with three dots`).toBe(true);
  }

  // The board still has nothing that changes anything.
  await noControls();
  const kept = await settled(dir);
  for (const n of WORDS) {
    const l = seen.lines[n] as Line;
    await page.mouse.click((l.left + l.right) / 2, (l.top + l.bottom) / 2);
  }
  await screen();
  expect(await travelers(dir), 'clicking the lines changed no work').toBe(kept);
  expect(snapshot(dir), 'nothing in the folder is rewritten').toEqual(before);
});

test('interview-6aa71f6c: stage 2 state-shared', async () => {
  test.setTimeout(300_000);
  const { dir, state } = makeFolder({
    lines: [
      {
        name: 'content',
        stations: [
          { name: 'drafting', worker: 'writer' },
          { name: 'reviewing', worker: 'checker', buffer: 20 },
          { name: 'published' },
        ],
      },
      { name: 'support', stations: [{ name: 'signing', worker: 'sorter', buffer: 20 }, { name: 'resolved' }] },
      { name: 'notes', stations: [{ name: 'noting', worker: 'shipper', buffer: 20 }, { name: 'noted' }] },
    ],
    workflows: [
      { name: 'draft', steps: [{ name: 'sketch', actor: 'script' }] },
      { name: 'review', steps: [{ name: 'inspect', actor: 'script' }, { name: 'read', actor: 'maya' }] },
      { name: 'sign', steps: [{ name: 'sign', actor: 'maya' }] },
      { name: 'note', steps: [{ name: 'note', actor: 'maya' }] },
    ],
    routings: [
      {
        kind: 'post',
        version: 1,
        operations: [{ at: 'drafting', run: 'draft' }, { at: 'reviewing', run: 'review' }, { at: 'published' }],
      },
      { kind: 'ticket', version: 1, operations: [{ at: 'signing', run: 'sign' }, { at: 'resolved' }] },
      { kind: 'memo', version: 1, operations: [{ at: 'noting', run: 'note' }, { at: 'noted' }] },
    ],
  });
  const num = (p: string, n: number) => `${p}-${String(n).padStart(2, '0')}`;
  const tickets = Array.from({ length: 16 }, (_, i) => num('tix', i + 1));
  const working = Array.from({ length: 4 }, (_, i) => num('pst', i + 1));
  const waitingPosts = Array.from({ length: 12 }, (_, i) => num('pst', i + 5));
  const memos = Array.from({ length: 5 }, (_, i) => num('mem', i + 1));
  for (const n of working) fs.writeFileSync(path.join(state, `hang-inspect-${n}`), '');
  await say('open_folder', { path: dir });
  try {
    for (const n of tickets) await say('order_work', { kind: 'ticket', name: n, about: 'all alike' });
    for (const n of [...working, ...waitingPosts]) await say('order_work', { kind: 'post', name: n, about: 'a mix' });
    for (const n of memos) await say('order_work', { kind: 'memo', name: n, about: 'a few' });
    await waitsFor([...tickets, ...waitingPosts, ...memos]);
    await page.setViewportSize({ width: 1280, height: 900 });

    const everyone = [...tickets, ...working, ...waitingPosts, ...memos];
    const stations = ['reviewing', 'signing', 'noting'];
    let seen = await look(everyone, stations);
    await expect
      .poll(
        async () => {
          await screen();
          seen = await look(everyone, stations);
          const here = everyone.every((n) => seen.lines[n] !== null) && stations.every((s) => seen.places[s]);
          return here && working.every((n) => (seen.lines[n] as Line).text.includes('working')) ? 'drawn' : 'not yet';
        },
        { message: 'every work is on the board', timeout: 60_000, intervals: [500, 1000] },
      )
      .toBe('drawn');
    const at = (n: string) => seen.lines[n] as Line;
    const places = seen.places as Record<string, Box>;

    // The shared state of a column, written once for the station: how many "waiting on" the station says.
    const saysInColumn = async (names: string[], station: string) => {
      const left = Math.min(...names.map((n) => at(n).left));
      const right = Math.max(...names.map((n) => at(n).right));
      const bottom = Math.max(...names.map((n) => at(n).bottom));
      const top = Math.min(...names.map((n) => at(n).top));
      const found = (await sayings('waiting on')).filter(
        (s) => (s.left + s.right) / 2 >= left && (s.left + s.right) / 2 <= right && s.top >= places[station].y && s.bottom <= bottom,
      );
      return { found, top };
    };

    // Every line of a crowded station says the same: it is written once, in a line at the top.
    for (const n of tickets) {
      expect(stationOf(at(n), places), `${n} is at signing`).toBe('signing');
      expect(at(n).rows, `${n} is one line`).toBe(1);
      expect(at(n).text, `${n} does not say its state again`).not.toContain('waiting');
    }
    const all = await saysInColumn(tickets, 'signing');
    expect(all.found.length, 'the state is written once for signing').toBe(1);
    expect(all.found[0].text, 'the line says all are waiting on a person').toMatch(/^all waiting on \S+/);
    expect(all.found[0].bottom, 'that line is at the top of the station').toBeLessThanOrEqual(all.top + 1);

    // The lines are not all the same: only the lines that differ from most say their state in words.
    for (const n of waitingPosts) {
      expect(stationOf(at(n), places), `${n} is at reviewing`).toBe('reviewing');
      expect(at(n).text, `${n}, like most, does not say its state`).not.toContain('waiting');
      expect(at(n).text, `${n}, like most, does not say its state`).not.toContain('working');
    }
    for (const n of working) {
      expect(stationOf(at(n), places), `${n} is at reviewing`).toBe('reviewing');
      expect(at(n).text, `${n}, which differs from most, says working`).toContain('working');
    }
    const some = await saysInColumn(waitingPosts, 'reviewing');
    expect(some.found.length, 'what most say is written once for reviewing').toBe(1);
    expect(some.found[0].text, 'the shared line counts those waiting on a person').toMatch(/^12 waiting on \S+/);

    // Each line keeps its colour; cards waiting on a person come first and are in the person colour.
    const person = at('tix-01').colours.filter((c) => !at('pst-01').colours.includes(c));
    expect(person.length, 'a card waiting on a person has a colour of its own').toBeGreaterThan(0);
    const worstWaiting = Math.max(...waitingPosts.map((n) => at(n).top));
    for (const n of waitingPosts) {
      expect(at(n).colours.some((c) => person.includes(c)), `${n} is in the person colour`).toBe(true);
    }
    for (const n of working) {
      expect(at(n).top, `${n}, working, comes after the cards waiting on a person`).toBeGreaterThan(worstWaiting);
      expect(at(n).colours.some((c) => person.includes(c)), `${n}, working, is not in the person colour`).toBe(false);
    }

    // A station that is not crowded keeps its full cards.
    for (const n of memos) {
      expect(at(n).rows, `${n} is in a station that is not crowded`).toBe(1);
      expect(at(n).text, `${n} keeps its kind`).toContain('memo');
      expect(at(n).text, `${n} keeps its state in words`).toContain('waiting on');
    }
  } finally {
    for (const n of working) fs.writeFileSync(path.join(state, `release-${n}`), '');
  }
});

test('interview-6aa71f6c: stage 3 name-on-hover', async () => {
  test.setTimeout(300_000);
  const long = 'quartz-the-longest-name-of-all-works-that-will-never-fit-on-one-line-of-a-narrow-column';
  const names = [...WORDS.slice(0, 15), long];
  const { dir, before, seen } = await crowdOfSixteen(names);

  // The board as it stands, once the factory has stopped moving the works.
  const kept = await settled(dir);
  await screen();
  const boardBefore = await page.locator('body').innerText();

  for (const n of ['amber', long]) {
    const l = seen.lines[n] as Line;
    expect(l.rows, `${n} is a one-line card in a crowded station`).toBe(1);
    const nameBefore = await countOf(n);
    await page.getByText(n, { exact: true }).first().hover();
    // The full name is shown: on the line itself as its hover text, or as a note that appears.
    await expect
      .poll(
        async () => {
          const now = (await look([n], EIGHT)).lines[n] as Line;
          const titled = now.titles.some((t) => t.includes(n));
          const shown = (await countOf(n)) > nameBefore;
          return titled || shown ? 'shown' : 'not shown';
        },
        { message: `hovering ${n} shows its full name`, timeout: 5_000, intervals: [200, 500] },
      )
      .toBe('shown');
  }

  // Hovering changes no work and nothing on the board.
  expect(await travelers(dir), 'hovering changed no work').toBe(kept);
  expect(snapshot(dir), 'nothing in the folder is rewritten').toEqual(before);
  await page.mouse.move(2, 2);
  expect(await page.locator('body').innerText(), 'nothing on the board changed').toBe(boardBefore);
});
