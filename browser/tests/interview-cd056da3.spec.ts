// The journey interview-cd056da3, one test per stage, named "interview-cd056da3: stage N <id>".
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
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'foreman-cd05-'));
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

async function waitsFor(names: string[]) {
  await expect
    .poll(async () => (await say('waiting')).toLowerCase(), { message: `${names.join(', ')} wait on the owner`, timeout: 40_000, intervals: [300, 500, 1000] })
    .toEqual(expect.stringMatching(new RegExp(names.map((n) => `(?=[\\s\\S]*${n})`).join(''))));
}

// ---- looking at the board ------------------------------------------------------------------------

type Box = { x: number; y: number; width: number; height: number };
const cx = (b: Box) => b.x + b.width / 2;
const word = (w: string): Locator => page.getByText(new RegExp(`^\\s*${w}\\s*$`, 'i'));

// Every place the words stand alone on the page.
async function placesOf(w: string): Promise<Box[]> {
  const out: Box[] = [];
  for (const l of await word(w).all()) {
    const b = await l.boundingBox();
    if (b && b.width > 0 && b.height > 0) out.push(b);
  }
  return out;
}
// Where a name is: the first place it stands.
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

type Card = { left: number; top: number; right: number; bottom: number; text: string; sig: string; look: string[] };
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
            const cs = getComputedStyle(n);
            const parts = [n, ...n.querySelectorAll('*')];
            out[name] = {
              left: r.left, top: r.top, right: r.right, bottom: r.bottom, text: t,
              sig: [cs.backgroundColor, cs.borderTopColor, cs.borderTopWidth, cs.boxShadow].join('|'),
              look: [...new Set(parts.map((e) => { const s = getComputedStyle(e); return s.color + '|' + s.backgroundColor; }))],
            };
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
  /waiting on/.test(c.text) ? 'waiting' : /working/.test(c.text) ? 'working' : /\bdone\b/.test(c.text) ? 'done' : /queued/.test(c.text) ? 'queued' : 'none';
function columnOf(c: Card, stations: Record<string, Box>): string {
  const mid = (c.left + c.right) / 2;
  return Object.entries(stations).sort((a, b) => Math.abs(cx(a[1]) - mid) - Math.abs(cx(b[1]) - mid))[0][0];
}

// ---- the stages ----------------------------------------------------------------------------------

test('interview-cd056da3: stage 1 arrived-is-done', async () => {
  test.setTimeout(300_000);
  // `measured` has nothing to run and nobody does it; a work stays there until its report exists, which
  // nobody makes. `making` has a step that runs.
  const { dir, state } = makeFolder({
    stations: [{ name: 'making', worker: 'writer', buffer: 20 }, { name: 'measured' }],
    workflows: [{ name: 'make', steps: [{ name: 'check', actor: 'script' }] }],
    operations: [{ at: 'making', run: 'make' }, { at: 'measured', produces: ['report'] }],
  });
  const before = snapshot(dir);
  await say('open_folder', { path: dir });
  fs.writeFileSync(path.join(state, 'hang-slow'), '');
  try {
    await say('order_work', { kind: 'post', name: 'slow', about: 'the slow one' });
    const seven = ['ant', 'bee', 'cat', 'dog', 'eel', 'fox', 'gnu'];
    for (const n of seven) await say('order_work', { kind: 'post', name: n, about: 'arrives at measured' });
    const names = ['making', 'measured'];
    await expect
      .poll(
        async () => {
          await screen();
          const c = await cards(['slow', 'gnu'], 'post');
          if (!c.slow || !c.gnu) return 'not yet';
          const st = await boxes(names);
          return `${stateOf(c.slow)} ${columnOf(c.slow, st)} ${columnOf(c.gnu, st)}`;
        },
        { message: 'slow is working at making and gnu has arrived at measured', timeout: 60_000, intervals: [500, 1000] },
      )
      .toBe('working making measured');

    const st = await boxes(names);
    const text = await screen();
    expect(text, 'no work says queued').not.toMatch(/\bqueued\b/);

    // The latest three of the works that arrived say done, in the last column.
    const all = await cards(['slow', ...seven], 'post');
    const shown = ['eel', 'fox', 'gnu'];
    for (const n of shown) {
      const k = all[n];
      expect(k, `${n}, one of the latest three, is a card`).not.toBeNull();
      expect(stateOf(k!), `${n} says done`).toBe('done');
      expect(columnOf(k!, st), `${n} is at measured`).toBe('measured');
    }
    for (const n of ['ant', 'bee', 'cat', 'dog']) {
      expect(all[n], `${n}, older than the latest three, is not shown`).toBeNull();
    }
    const slow = all.slow!;
    expect(stateOf(slow), 'a work at a station with a step to run does not say done').toBe('working');
    expect(all.gnu!.sig, 'a done card looks unlike one working').not.toBe(slow.sig);
    const working = new Set(slow.look);
    expect(all.gnu!.look.some((l) => !working.has(l)), 'done has a colour of its own').toBe(true);

    // A count says how many more there are.
    let counted = false;
    const half = Math.abs(cx(st.measured) - cx(st.making)) / 2;
    for (const l of await page.getByText(/(^|\D)4(\D|$)/).all()) {
      const b = await l.boundingBox();
      if (b && Math.abs(cx(b) - cx(st.measured)) <= half) counted = true;
    }
    expect(counted, 'the last column says 4 more are done').toBe(true);

    // Nothing on the board changes a work.
    await noControls();
    const kept = await settled(dir);
    for (const k of Object.values(all)) {
      if (k) await page.mouse.click((k.left + k.right) / 2, (k.top + k.bottom) / 2);
    }
    await screen();
    expect(await travelers(dir), 'clicking the cards changed no work').toBe(kept);
    expect(snapshot(dir), 'nothing in the folder is rewritten').toEqual(before);
  } finally {
    fs.writeFileSync(path.join(state, 'release-slow'), '');
  }
});

test('interview-cd056da3: stage 2 cards-first', async () => {
  test.setTimeout(300_000);
  // `editing` has ten steps; `checking` has one, for a person; `shipped` has none.
  const tenSteps = ['check', 'trim', 'tidy', 'align', 'fold', 'sand', 'wax', 'buff', 'shine', 'pack'];
  const { dir, state } = makeFolder({
    stations: [
      { name: 'editing', worker: 'writer', buffer: 20 },
      { name: 'checking', worker: 'checker', buffer: 20 },
      { name: 'shipped' },
    ],
    workflows: [
      { name: 'edit', steps: tenSteps.map((name) => ({ name, actor: 'script' })) },
      { name: 'review', steps: [{ name: 'read', actor: 'maya' }] },
    ],
    operations: [{ at: 'editing', run: 'edit' }, { at: 'checking', run: 'review' }, { at: 'shipped' }],
  });
  const before = snapshot(dir);
  await say('open_folder', { path: dir });
  fs.writeFileSync(path.join(state, 'hang-slow'), '');
  try {
    // ant is done, at shipped; mike waits on the owner at checking; slow is working at editing.
    await say('order_work', { kind: 'post', name: 'ant', about: 'to be done' });
    // ant has no hang file of its own: it runs through editing, and waits at checking.
    await waitsFor(['ant']);
    await say('yes', { name: 'ant' });
    await say('order_work', { kind: 'post', name: 'slow', about: 'the slow one' });
    await say('order_work', { kind: 'post', name: 'mike', about: 'a memo' });
    await waitsFor(['mike']);
    const names = ['editing', 'checking', 'shipped'];
    await expect
      .poll(
        async () => {
          await screen();
          const c = await cards(['slow', 'mike', 'ant'], 'post');
          if (!c.slow || !c.mike || !c.ant) return 'not yet';
          const st = await boxes(names);
          return [c.slow, c.mike, c.ant].map((k) => columnOf(k, st)).join(' ');
        },
        { message: 'a card in each column', timeout: 60_000, intervals: [500, 1000] },
      )
      .toBe('editing checking shipped');

    const st = await boxes(names);
    const c = await cards(['slow', 'mike', 'ant'], 'post');
    const first: Record<string, Card> = { editing: c.slow!, checking: c.mike!, shipped: c.ant! };

    // In every column the first card starts right under the station's name and who does it.
    const whoOf: Record<string, string | null> = { editing: 'writer', checking: 'checker', shipped: null };
    for (const n of names) {
      const k = first[n];
      let bottom = st[n].y + st[n].height;
      for (const p of await placesOf(n)) if (p.y < k.top) bottom = Math.max(bottom, p.y + p.height);
      const who = whoOf[n];
      if (who) {
        for (const p of await placesOf(who)) if (p.y < k.top) bottom = Math.max(bottom, p.y + p.height);
      }
      expect(k.top - bottom, `${n}'s first card starts right under its name and who does it`).toBeLessThan(40);
      expect(k.top - bottom, `${n}'s first card is not over its name`).toBeGreaterThanOrEqual(-1);
    }
    // At the same height across all columns, however many steps a station has.
    const tops = names.map((n) => first[n].top);
    expect(Math.max(...tops) - Math.min(...tops), 'the first cards are level across the columns').toBeLessThanOrEqual(2);

    // The steps are folded away.
    for (const s of [...tenSteps, 'read']) {
      await expect(word(s), `the step ${s} is not shown`).toBeHidden();
    }

    // The owner opens the station in the page itself; the steps show, and no card moves.
    let opened = false;
    for (const s of await page.locator('summary').all()) {
      const b = await s.boundingBox();
      if (b && columnOf({ left: b.x, right: b.x + b.width } as Card, st) === 'editing') {
        await s.click();
        opened = true;
        break;
      }
    }
    expect(opened, 'editing can be opened in the page').toBe(true);
    for (const s of tenSteps) await expect(word(s).first(), `the step ${s} shows once editing is open`).toBeVisible();
    const after = (await cards(['slow', 'mike', 'ant'], 'post')) as Record<string, Card>;
    expect(after.slow.top, 'opening editing moves no card of editing').toBeCloseTo(first.editing.top, 0);
    expect(after.mike.top, 'opening editing moves no card of checking').toBeCloseTo(first.checking.top, 0);
    expect(after.ant.top, 'opening editing moves no card of shipped').toBeCloseTo(first.shipped.top, 0);
    for (const s of tenSteps) {
      const b = await box(s);
      expect(b.y, `the step ${s} is not above or among the cards`).toBeGreaterThanOrEqual(after.slow.bottom - 1);
    }

    // The board still has nothing that changes anything.
    await noControls();
    const kept = await settled(dir);
    await screen();
    expect(await travelers(dir), 'looking at the board changes no work').toBe(kept);
    expect(snapshot(dir), 'nothing in the folder is rewritten').toEqual(before);
  } finally {
    fs.writeFileSync(path.join(state, 'release-slow'), '');
  }
});
