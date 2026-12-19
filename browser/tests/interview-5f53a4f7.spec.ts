// The journey interview-5f53a4f7, one test per stage, named "interview-5f53a4f7: stage N <id>".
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
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'foreman-5f53-'));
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

test('interview-5f53a4f7: stage 1 done-latest-three', async () => {
  test.setTimeout(300_000);
  // `measured` has nothing to run and nobody does it: a work that arrives there is done.
  const { dir } = makeFolder({
    lines: [{ name: 'line', stations: [{ name: 'making', worker: 'writer', buffer: 20 }, { name: 'measured' }] }],
    workflows: [{ name: 'make', steps: [{ name: 'check', actor: 'script' }] }],
    routings: [{ kind: 'post', version: 1, operations: [{ at: 'making', run: 'make' }, { at: 'measured', produces: ['report'] }] }],
  });
  const before = snapshot(dir);
  await say('open_folder', { path: dir });
  const names = ['making', 'measured'];

  // A count is a number standing in the last column, under its name.
  const countsIn = async (st: Record<string, Box>, number: RegExp) => {
    const half = Math.abs(cx(st.measured) - cx(st.making)) / 2;
    let found = false;
    for (const l of await page.getByText(number).all()) {
      const b = await l.boundingBox();
      if (b && b.y >= st.measured.y && Math.abs(cx(b) - cx(st.measured)) <= half) found = true;
    }
    return found;
  };

  // Three finished works: all three are shown, and there is no count.
  for (const n of ['ant', 'bee', 'cat']) await say('order_work', { kind: 'post', name: n, about: 'arrives at measured' });
  await expect
    .poll(
      async () => {
        await screen();
        const c = await cards(['ant', 'bee', 'cat'], 'post');
        if (Object.values(c).some((k) => k === null)) return 'not yet';
        const at = await boxes(names);
        return Object.values(c).every((k) => stateOf(k!) === 'done' && columnOf(k!, at) === 'measured') ? 'arrived' : 'not yet';
      },
      { message: 'the three works have arrived at measured', timeout: 60_000, intervals: [500, 1000] },
    )
    .toBe('arrived');
  let st = await boxes(names);
  const three = await cards(['ant', 'bee', 'cat'], 'post');
  for (const n of ['ant', 'bee', 'cat']) {
    expect(stateOf(three[n]!), `${n} says done`).toBe('done');
    expect(columnOf(three[n]!, st), `${n} is at measured`).toBe('measured');
  }
  expect(await countsIn(st, /\d/), 'with three finished works there is no count').toBe(false);

  // Seven finished works: only the latest three are shown, and a count says 4 more.
  const four = ['dog', 'eel', 'fox', 'gnu'];
  for (const n of four) await say('order_work', { kind: 'post', name: n, about: 'arrives at measured' });
  const seven = ['ant', 'bee', 'cat', ...four];
  await expect
    .poll(
      async () => {
        await screen();
        const c = await cards(seven, 'post');
        // All seven have settled at measured, in the factory's own account, and the latest three say done.
        // The count of the rest standing at 4 means all seven are done and in the last column.
        const settled = await countsIn(await boxes(names), /(^|\D)4(\D|$)/);
        const latest = ['eel', 'fox', 'gnu'].every((n) => c[n] && stateOf(c[n]!) === 'done');
        return settled && latest ? 'all seven have arrived' : 'not yet';
      },
      { message: 'all seven works have arrived at measured', timeout: 60_000, intervals: [500, 1000] },
    )
    .toBe('all seven have arrived');
  st = await boxes(names);
  const all = await cards(seven, 'post');
  for (const n of ['eel', 'fox', 'gnu']) {
    const k = all[n];
    expect(k, `${n}, one of the latest three, is a card`).not.toBeNull();
    expect(stateOf(k!), `${n} says done`).toBe('done');
    expect(columnOf(k!, st), `${n} is at measured`).toBe('measured');
  }
  for (const n of ['ant', 'bee', 'cat', 'dog']) {
    expect(all[n], `${n}, older than the latest three, is not shown`).toBeNull();
  }
  expect(await countsIn(st, /(^|\D)4(\D|$)/), 'the last column says 4 more are done').toBe(true);

  // Nothing on the board changes a work.
  await noControls();
  const kept = await settled(dir);
  for (const k of Object.values(all)) {
    if (k) await page.mouse.click((k.left + k.right) / 2, (k.top + k.bottom) / 2);
  }
  await screen();
  expect(await travelers(dir), 'clicking the cards changed no work').toBe(kept);
  expect(snapshot(dir), 'nothing in the folder is rewritten').toEqual(before);
});

type Seen = {
  top: number;
  bottom: number;
  height: number;
  nameHeight: number;
  oneLine: boolean;
  text: string;
  colours: string[];
  left: number;
  right: number;
};

// Everything the crowded-column stage looks at, taken in one go from one drawing of the page.
async function measure(names: string[], stations: string[], held: string) {
  return await page.evaluate(
    ({ names, stations, held }) => {
      const own = (e: Element) =>
        [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim().toLowerCase();
      const flat = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
      const all = [...document.body.querySelectorAll('*')];
      const cards: Record<string, any> = {};
      for (const name of names) {
        cards[name] = null;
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
        const nb = el.getBoundingClientRect();
        const parts = [card, ...card.querySelectorAll('*')];
        const leaves = parts.filter((e) => e.children.length === 0 && flat(e.textContent || '') !== '');
        const oneLine = leaves.every((e) => {
          const b = e.getBoundingClientRect();
          const mid = (b.top + b.bottom) / 2;
          return mid >= nb.top - 3 && mid <= nb.bottom + 3;
        });
        const colours = new Set<string>();
        for (const e of parts) {
          const s = getComputedStyle(e);
          for (const c of [s.color, s.backgroundColor, s.borderTopColor, s.borderLeftColor]) {
            if (c && c !== 'rgba(0, 0, 0, 0)') colours.add(c);
          }
        }
        cards[name] = {
          top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height, nameHeight: nb.height,
          oneLine, text: flat(card.textContent || ''), colours: [...colours],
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
      const h = all.find((e) => own(e) === held && e.children.length === 0);
      const hb = h ? h.getBoundingClientRect() : null;
      return { cards, places, held: hb ? { top: hb.top, bottom: hb.bottom } : null, viewport: innerHeight };
    },
    { names, stations, held },
  );
}

test('interview-5f53a4f7: stage 2 crowded-compact', async () => {
  test.setTimeout(300_000);
  // `reviewing` has a step for a person, so a work waits there on the owner; `signing` has the same, on
  // its own line, for five tickets; `publishing` is where one work is stopped, so the hold has a work in it.
  const { dir, state } = makeFolder(
    {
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
        { name: 'support', stations: [{ name: 'signing', worker: 'sorter', buffer: 20 }, { name: 'resolved' }] },
      ],
      workflows: [
        { name: 'draft', steps: [{ name: 'sketch', actor: 'script' }] },
        { name: 'review', steps: [{ name: 'inspect', actor: 'script' }, { name: 'read', actor: 'maya' }] },
        { name: 'publish', steps: [{ name: 'push', actor: 'script' }] },
        { name: 'sign', steps: [{ name: 'sign', actor: 'maya' }] },
      ],
      routings: [
        {
          kind: 'post',
          version: 1,
          operations: [
            { at: 'drafting', run: 'draft' },
            { at: 'reviewing', run: 'review' },
            { at: 'publishing', run: 'publish' },
            { at: 'published' },
          ],
        },
        { kind: 'ticket', version: 1, operations: [{ at: 'signing', run: 'sign' }, { at: 'resolved' }] },
      ],
    },
    { 'kiln/push': { verdict: 'broken', note: 'the server refused the upload' } },
  );
  const before = snapshot(dir);
  // aaa and bbb stay working at reviewing, and are the oldest there.
  for (const n of ['aaa', 'bbb']) fs.writeFileSync(path.join(state, `hang-inspect-${n}`), '');
  await say('open_folder', { path: dir });
  try {
    // One work is stopped at the hold.
    await say('order_work', { kind: 'post', name: 'kiln', about: 'to be stopped' });
    await waitsFor(['kiln']);
    await say('yes', { name: 'kiln' });
    await expect
      .poll(async () => (await screen()).includes('the server refused the upload'), {
        message: 'the hold shows kiln stopped',
        timeout: 60_000,
        intervals: [500, 1000],
      })
      .toBe(true);

    // Sixteen works at reviewing: two working, fourteen waiting on the owner. Five tickets wait at signing.
    const waiting = Array.from({ length: 14 }, (_, i) => `n${String(i + 1).padStart(2, '0')}`);
    const tickets = ['tk1', 'tk2', 'tk3', 'tk4', 'tk5'];
    for (const n of ['aaa', 'bbb', ...waiting]) await say('order_work', { kind: 'post', name: n, about: 'one of sixteen' });
    for (const n of tickets) await say('order_work', { kind: 'ticket', name: n, about: 'one of five' });
    await waitsFor([...waiting, ...tickets]);

    await page.setViewportSize({ width: 1280, height: 900 });
    const crowd = ['aaa', 'bbb', ...waiting];
    const stations = ['drafting', 'reviewing', 'publishing', 'published', 'signing', 'resolved'];
    let seen = await measure([...crowd, ...tickets], stations, 'kiln');
    await expect
      .poll(
        async () => {
          await screen();
          seen = await measure([...crowd, ...tickets], stations, 'kiln');
          const missing = [...crowd, ...tickets].filter((n) => seen.cards[n] === null);
          return missing.length === 0 && seen.held !== null && seen.places.reviewing && seen.places.signing ? 'drawn' : 'not yet';
        },
        { message: 'every work is on the board', timeout: 60_000, intervals: [500, 1000] },
      )
      .toBe('drawn');

    const at = (n: string) => seen.cards[n] as Seen;
    const column = (n: string) => columnOf(at(n), seen.places as Record<string, Box>);

    // A column with more than five cards shows every card as one line.
    for (const n of crowd) {
      const k = at(n);
      expect(column(n), `${n} is in the column of reviewing`).toBe('reviewing');
      expect(k.oneLine, `${n} is one line`).toBe(true);
      expect(k.height, `${n} is one line high`).toBeLessThanOrEqual(k.nameHeight * 2.5);
    }

    // Sixteen cards take about the room five full cards take; a column of five keeps full cards.
    for (const n of tickets) {
      expect(column(n), `${n} is in the column of signing`).toBe('signing');
      expect(at(n).oneLine, `${n}, in a column of five, is a full card`).toBe(false);
      expect(at(n).text, `${n} keeps its kind`).toContain('ticket');
    }
    const room = (ns: string[]) => Math.max(...ns.map((n) => at(n).bottom)) - Math.min(...ns.map((n) => at(n).top));
    expect(room(crowd), 'sixteen cards take about the room five full cards take').toBeLessThanOrEqual(room(tickets) * 1.35);

    // Cards waiting on a person come first, in the person colour, and every one is shown.
    const worstWaiting = Math.max(...waiting.map((n) => at(n).top));
    for (const n of ['aaa', 'bbb']) {
      expect(at(n).top, `${n}, working, comes after the cards waiting on a person`).toBeGreaterThan(worstWaiting);
    }
    const person = at('tk1').colours.filter((c) => !at('aaa').colours.includes(c));
    expect(person.length, 'a card waiting on a person has a colour of its own').toBeGreaterThan(0);
    for (const n of waiting) {
      expect(at(n).colours.some((c) => person.includes(c)), `${n} is in the person colour`).toBe(true);
    }
    expect([...at('aaa').colours].sort(), 'a working card has its own state colour').not.toEqual([...at('n01').colours].sort());

    // The hold stays in view without scrolling the page down.
    const held = seen.held!;
    expect(held.top, 'the hold is in view').toBeGreaterThanOrEqual(0);
    expect(held.bottom, 'the hold is in view without scrolling down').toBeLessThanOrEqual(seen.viewport);

    // The board still has nothing that changes anything.
    await noControls();
    const kept = await settled(dir);
    for (const n of crowd) {
      const k = at(n);
      await page.mouse.click((k.left + k.right) / 2, (k.top + k.bottom) / 2);
    }
    await screen();
    expect(await travelers(dir), 'clicking the cards changed no work').toBe(kept);
    expect(snapshot(dir), 'nothing in the folder is rewritten').toEqual(before);
  } finally {
    for (const n of ['aaa', 'bbb']) fs.writeFileSync(path.join(state, `release-${n}`), '');
  }
});

test('interview-5f53a4f7: stage 3 send-back-band-short', async () => {
  test.setTimeout(120_000);
  const names = ['drafting', 'reviewing', 'publishing', 'published'];
  // The line sends work back three ways: from reviewing to drafting, from publishing to reviewing, and
  // from publishing to drafting.
  const { dir } = makeFolder({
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
    ],
    workflows: [
      { name: 'draft', steps: [{ name: 'write', actor: 'agent' }] },
      { name: 'review', steps: [{ name: 'read', actor: 'maya' }] },
      { name: 'publish', steps: [{ name: 'push', actor: 'script' }] },
    ],
    routings: ['post', 'memo'].map((kind) => ({
      kind,
      version: 1,
      operations: [
        { at: 'drafting', run: 'draft' },
        { at: 'reviewing', run: 'review', on: { rejected: 'drafting' } },
        { at: 'publishing', run: 'publish', on: { failed: 'reviewing', broken: 'drafting' } },
        { at: 'published' },
      ],
    })),
  });
  const before = snapshot(dir);
  await say('open_folder', { path: dir });
  await screen();
  const st = await boxes(names);
  const marks: Record<string, [string, string]> = {
    rejected: ['reviewing', 'drafting'],
    failed: ['publishing', 'reviewing'],
    broken: ['publishing', 'drafting'],
  };

  // Every mark is still shown, readable, on the stretch between its two stations.
  const seen: Record<string, Box> = {};
  for (const [w, [from, to]] of Object.entries(marks)) {
    const one = page.getByText(new RegExp(w, 'i'));
    expect(await one.count(), `${w} is shown once`).toBe(1);
    await expect(one.first(), `the send-back ${w} is on the screen`).toBeVisible();
    const b = (await one.first().boundingBox())!;
    const lo = Math.min(cx(st[from]), cx(st[to])) - 5;
    const hi = Math.max(cx(st[from]), cx(st[to])) + 5;
    expect(cx(b), `${w} sits between ${to} and ${from}`).toBeGreaterThanOrEqual(lo);
    expect(cx(b), `${w} sits between ${to} and ${from}`).toBeLessThanOrEqual(hi);
    expect(b.height, `${w} can be read`).toBeGreaterThanOrEqual(8);
    expect(b.width, `${w} can be read`).toBeGreaterThanOrEqual(20);
    seen[w] = b;
  }

  // No mark sits on another.
  const ws = Object.keys(seen);
  for (let i = 0; i < ws.length; i++) {
    for (let j = i + 1; j < ws.length; j++) {
      const a = seen[ws[i]], b = seen[ws[j]];
      const apart = a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
      expect(apart, `${ws[i]} and ${ws[j]} do not lie on top of each other`).toBe(true);
    }
  }

  // The band is as short as it can be: each row of marks takes no more than a mark and a little over.
  const markHeight = Math.max(...ws.map((w) => seen[w].height));
  const mids = ws.map((w) => seen[w].y + seen[w].height / 2).sort((a, b) => a - b);
  let rows = 1;
  for (let i = 1; i < mids.length; i++) if (mids[i] - mids[i - 1] > markHeight / 2) rows++;
  const namesTop = Math.min(...names.map((n) => st[n].y));
  const bandTop = Math.min(...ws.map((w) => seen[w].y));
  const bandBottom = Math.max(...ws.map((w) => seen[w].y + seen[w].height));
  expect(namesTop - bandTop, `the band of ${rows} rows of marks is no taller than its marks need`).toBeLessThanOrEqual(rows * (markHeight + 6));
  // The station names start right under the band.
  expect(namesTop - bandBottom, 'the station names start right under the band').toBeLessThanOrEqual(6);
  expect(namesTop - bandBottom, 'the station names are under the band, not over it').toBeGreaterThanOrEqual(-1);

  await noControls();
  expect(snapshot(dir), 'nothing in the folder is rewritten').toEqual(before);
});
