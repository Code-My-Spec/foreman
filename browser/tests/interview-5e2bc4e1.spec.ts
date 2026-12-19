// The journey interview-5e2bc4e1, one test per stage, named "interview-5e2bc4e1: stage N <id>".
// The owner "tells Claude" through Claude's tools (POST /mcp); the screen (GET /screen) is only looked at.
// The factory folder is made here, in a temp dir, of the shape the marketing factory has: a factory.json,
// a `hooks.perform` program that does each step, and an `up`. It also holds a "foreman-kit.json" and a
// "plugin/prompts" folder, which Foreman is to know nothing of.
// No stage needs another to have run: each opens the folder (once) and orders work of its own.
import { test, expect, type Page } from '@playwright/test';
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

// ---- the folder -----------------------------------------------------------------------------

const FACTORY = (dir: string) => ({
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
    { name: 'support', stations: [{ name: 'triaging', worker: 'sorter' }, { name: 'resolved' }] },
  ],
  workers: [{ name: 'writer' }, { name: 'checker' }, { name: 'shipper' }, { name: 'sorter' }, { name: 'manager' }],
  workflows: [
    {
      name: 'draft',
      steps: [
        { name: 'write', actor: 'agent' },
        { name: 'lint', actor: 'script', on: { failed: 'write' } },
      ],
    },
    { name: 'review', steps: [{ name: 'read', actor: 'maya' }] },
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
    {
      kind: 'post',
      version: 1,
      operations: [
        { at: 'drafting', run: 'draft' },
        { at: 'reviewing', run: 'review', on: { rejected: 'drafting' } },
        { at: 'publishing', run: 'publish', on: { failed: 'reviewing' } },
        { at: 'published' },
      ],
    },
    {
      kind: 'ticket',
      version: 1,
      operations: [{ at: 'triaging', run: 'triage' }, { at: 'resolved' }],
    },
  ],
  hold: { worker: 'manager', run: 'fix' },
  hooks: { perform: [process.execPath, path.join(dir, 'step.js')], check: [], parts: [] },
  events: [],
});

// Does one step. An agent's or a script's step ends as the test's script.json says for it (done, with a
// note, when it says nothing), after its gate is opened when it names one; anyone else's step is not
// done yet. What it keeps is kept beside the folder, never in it.
const STEP_JS = `
const fs = require('fs');
const path = require('path');
const state = __dirname + '-state';
let raw = '';
process.stdin.on('data', (d) => (raw += d));
process.stdin.on('end', async () => {
  const { step, traveler } = JSON.parse(raw);
  if (step.actor !== 'agent' && step.actor !== 'script') {
    process.stdout.write('{}');
    return;
  }
  fs.mkdirSync(state, { recursive: true });
  const id = traveler.key + '/' + step.name;
  fs.appendFileSync(path.join(state, 'ran.log'), id + '\\n');
  const n = fs.readFileSync(path.join(state, 'ran.log'), 'utf8').split('\\n').filter((l) => l === id).length - 1;
  let script = {};
  try { script = JSON.parse(fs.readFileSync(path.join(state, 'script.json'), 'utf8')); } catch (e) {}
  const out = (script[id] || [])[n] || {};
  if (out.gate) {
    const gate = path.join(state, 'gate-' + traveler.key + '-' + step.name + '-' + n);
    for (let i = 0; i < 1200 && !fs.existsSync(gate); i++) await new Promise((r) => setTimeout(r, 100));
  }
  process.stdout.write(JSON.stringify({ verdict: out.verdict || 'done', note: out.note || step.name + ' ended' }));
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

// What the folder says of what a step is told and given: Foreman is to show none of it.
const TOLD = 'Write the post in two hundred words';
const READ_TOLD = 'Read it for tone and facts';
const PROMPT = 'Open with a question and keep the voice dry';
const SKILL = 'short-form';
const MCP = 'wordpress';
const PLUGIN = 'seo-pack';
const KIT = [
  { workflow: 'draft', step: 'write', told: TOLD, skills: [SKILL], mcp_servers: [MCP], plugins: [PLUGIN] },
  { workflow: 'review', step: 'read', told: READ_TOLD, skills: [], mcp_servers: [], plugins: [] },
];

let folder: string | undefined;
let opened = false;
let state = '';
const script: Record<string, { verdict?: string; note?: string; gate?: boolean }[]> = {};

function prepare(): string {
  if (!folder) {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'foreman-5e2b-'));
    state = folder + '-state';
    fs.mkdirSync(state, { recursive: true });
    fs.writeFileSync(path.join(folder, 'factory.json'), JSON.stringify(FACTORY(folder), null, 2));
    fs.writeFileSync(path.join(folder, 'step.js'), STEP_JS);
    fs.writeFileSync(path.join(folder, 'up'), UP, { mode: 0o755 });
    fs.writeFileSync(path.join(folder, 'foreman-kit.json'), JSON.stringify(KIT, null, 2));
    fs.mkdirSync(path.join(folder, 'plugin', 'prompts'), { recursive: true });
    fs.writeFileSync(path.join(folder, 'plugin', 'prompts', 'write.md'), PROMPT + '\n');
    fs.writeFileSync(path.join(folder, 'plugin', 'prompts', 'read.md'), READ_TOLD + '\n');
    fs.writeFileSync(path.join(state, 'script.json'), '{}');
  }
  return folder;
}

// What the step program does for each (work/step), in the order it is run; gate: it waits to be released.
function steps(more: typeof script) {
  Object.assign(script, more);
  const tmp = path.join(state, 'script.tmp');
  fs.writeFileSync(tmp, JSON.stringify(script));
  fs.renameSync(tmp, path.join(state, 'script.json'));
}
function release(work: string, step: string, n = 0) {
  fs.writeFileSync(path.join(state, `gate-${work}-${step}-${n}`), '');
}
function ran(work: string, step: string): number {
  const log = path.join(state, 'ran.log');
  if (!fs.existsSync(log)) return 0;
  return fs.readFileSync(log, 'utf8').split('\n').filter((l) => l === `${work}/${step}`).length;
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

async function ensureOpen() {
  const dir = prepare();
  if (!opened) {
    await say('open_folder', { path: dir });
    opened = true;
  }
  return dir;
}

// The screen's words, in lower case (the folder's names are all lower case).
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

const WORKS = ['harbor', 'ivory', 'kiln', 'lilac', 'amber', 'onyx'];
const STATIONS = ['drafting', 'reviewing', 'publishing', 'published', 'triaging', 'resolved', 'hold'];
const SENT_BACK = /sent back|goes back|back to|send-back/;

// The words of one work's card on the board, with the station of its column right after its name.
async function cardOf(name: string): Promise<string> {
  return await cardNow(page, name, STATIONS);
}
// The station a work is at: the first station named after its name.
function where(card: string, name: string): string {
  const head = card.slice(name.length, name.length + 200);
  let best = '';
  let at = Infinity;
  for (const s of STATIONS) {
    const i = head.indexOf(s);
    if (i >= 0 && i < at) {
      at = i;
      best = s;
    }
  }
  return best;
}
function near(text: string, re: RegExp, word: string, span = 200): boolean {
  for (const m of text.matchAll(new RegExp(re.source, 'g'))) {
    const i = m.index ?? 0;
    if (text.slice(Math.max(0, i - span), i + m[0].length + span).includes(word)) return true;
  }
  return false;
}

// Looks at the screen again and again until the work's part of it is as wanted.
async function until(name: string, ok: (card: string) => boolean, why: string): Promise<string> {
  let last = '';
  await expect
    .poll(
      async () => {
        await screen();
        last = await cardOf(name);
        return last !== '' && ok(last);
      },
      { message: `${name}: ${why}`, timeout: 30_000, intervals: [300, 500, 1000] },
    )
    .toBe(true);
  return last;
}
const atStation = (name: string, station: string) => (c: string) => where(c, name) === station;
const waitsOnMaya = (c: string) => /waiting on[\s\S]{0,30}maya/.test(c);

// ---- the stages ----------------------------------------------------------------------------------

test('interview-5e2bc4e1: stage 1 plain-steps', async () => {
  const dir = prepare();
  const before = snapshot(dir);
  expect(Object.keys(before), 'the folder has its kit file').toContain('foreman-kit.json');
  expect(Object.keys(before), 'the folder has its prompts').toContain(path.join('plugin', 'prompts', 'write.md'));

  await say('open_folder', { path: dir });
  opened = true;

  // Each step shows its name, who does it, and where each of its outcomes sends the work back.
  const text = await screen();
  // The steps are folded away until the stations are opened.
  const withSteps = await page.evaluate(() => {
    document.querySelectorAll('details').forEach((d) => (d.open = true));
    return document.body.innerText.toLowerCase();
  });
  for (const n of ['write', 'lint', 'read', 'push', 'confirm']) expect(withSteps, `step ${n}`).toContain(n);
  expect(text.match(/rejected/g)?.length, 'the rail shows rejected').toBe(1);
  expect(text.match(/failed/g)?.length, 'the rail shows failed once: publishing back to reviewing').toBe(1);

  // Nothing of what a step is told, nor of skills, MCP servers or plugins, though the folder says them.
  for (const said of [TOLD, READ_TOLD, PROMPT, SKILL, MCP, PLUGIN]) {
    expect(text, `the screen shows nothing of "${said}"`).not.toContain(said.toLowerCase());
  }
  expect(text).not.toMatch(/skills/);
  expect(text).not.toMatch(/mcp server/);
  expect(text).not.toMatch(/plugins/);

  // Claude has no tool for any of it.
  const listed = await page.request.post('/mcp', {
    data: { jsonrpc: '2.0', id: ++rpcId, method: 'tools/list', params: {} },
  });
  const names: string[] = ((await listed.json()).result?.tools ?? []).map((t: { name: string }) => t.name);
  expect(names.length, 'Claude has tools').toBeGreaterThan(0);
  for (const gone of ['set_told', 'set_kit']) expect(names, `no tool ${gone}`).not.toContain(gone);
  for (const asked of [
    { tool: 'set_told', args: { workflow: 'draft', step: 'write', text: 'Write it short' } },
    { tool: 'set_kit', args: { workflow: 'draft', step: 'write', skills: ['a'], mcp_servers: ['b'], plugins: ['c'] } },
  ]) {
    const r = await tell(asked.tool, asked.args);
    expect(r.refused, `${asked.tool} is refused`).toBe(true);
    expect(r.text.toLowerCase(), `${asked.tool} is refused as no such tool`).toMatch(
      /no such tool|unknown tool|no tool/,
    );
  }
  const after = await screen();
  expect(after).not.toContain('write it short');

  // The folder is read and not rewritten; the screen offers nothing to press or fill.
  expect(snapshot(dir), 'nothing in the folder is rewritten').toEqual(before);
  await noControls();
});

test('interview-5e2bc4e1: stage 2 line-kept', async () => {
  const dir = await ensureOpen();
  steps({
    'harbor/write': [{ note: 'wrote harbor' }],
    'harbor/lint': [{ note: 'harbor lint ok' }],
    'ivory/write': [{ note: 'first draft' }, { note: 'second draft', gate: true }],
    'kiln/push': [{ verdict: 'broken', note: 'the server refused the upload' }, { note: 'pushed again' }],
  });
  const before = snapshot(dir);

  // Every line and its stations in order, the workers, kinds of work with routes, the hold.
  let text = await screen();
  for (const n of ['content', 'support']) expect(text, `line ${n}`).toContain(n);
  const order = ['drafting', 'reviewing', 'publishing', 'published'].map((s) => text.indexOf(s));
  order.forEach((i, k) => expect(i, `station ${k} is shown`).toBeGreaterThanOrEqual(0));
  expect(order[0]).toBeLessThan(order[1]);
  expect(order[1]).toBeLessThan(order[2]);
  expect(order[2]).toBeLessThan(order[3]);
  for (const n of ['triaging', 'resolved']) expect(text, `station ${n}`).toContain(n);
  for (const n of ['writer', 'checker', 'shipper', 'sorter', 'manager']) expect(text, `worker ${n}`).toContain(n);
  expect(text).toMatch(/hold/);
  expect(text).toContain('manager');
  expect(text).toContain('rejected');

  // Ordering work works through Claude's tools alone.
  await say('order_work', { kind: 'post', name: 'harbor', about: 'why harbors' });
  await say('order_work', { kind: 'post', name: 'ivory', about: 'why ivory' });
  const waiting = await until(
    'harbor',
    (c) => atStation('harbor', 'reviewing')(c) && waitsOnMaya(c),
    'it waits on maya at reviewing',
  );
  expect(waiting).toMatch(/waiting on[\s\S]{0,30}maya/);
  const harbor = (await say('show_work', { name: 'harbor' })).toLowerCase();
  expect(harbor).toContain('wrote harbor');
  expect(harbor).toContain('harbor lint ok');

  // Answering a step that is a person's: yes, then no with a reason.
  await say('answer', { name: 'harbor', outcome: 'done', note: 'looks right to me' });
  const yes = await until(
    'harbor',
    (c) => atStation('harbor', 'published')(c) && /done/.test(c),
    'the work is done and moved on',
  );
  expect(yes).toMatch(/done/);
  await expect
    .poll(async () => (await say('show_work', { name: 'harbor' })).toLowerCase(), {
      message: 'what was done is kept',
      timeout: 30_000,
      intervals: [300, 500, 1000],
    })
    .toContain('confirm');
  const answered = (await say('show_work', { name: 'harbor' })).toLowerCase();
  expect(answered, 'the answer is kept with the step').toContain('looks right to me');
  for (const s of ['write', 'lint', 'read', 'push', 'confirm']) expect(answered, `step ${s} is kept`).toContain(s);

  await until('ivory', (c) => atStation('ivory', 'reviewing')(c) && waitsOnMaya(c), 'ivory waits on maya');
  await say('no', { name: 'ivory', why: 'tone is flat' });
  await until('ivory', (c) => atStation('ivory', 'drafting')(c), 'the work is back at drafting');
  expect((await say('show_work', { name: 'ivory' })).toLowerCase(), 'the answer is kept with the step').toContain(
    'tone is flat',
  );
  release('ivory', 'write', 1);

  // The stop at the hold, and sending a held work back, through Claude's tools alone.
  await say('order_work', { kind: 'post', name: 'kiln', about: 'why kiln' });
  await until('kiln', (c) => atStation('kiln', 'reviewing')(c) && waitsOnMaya(c), 'kiln waits');
  await say('yes', { name: 'kiln' });
  const held = await until('kiln', atStation('kiln', 'hold'), 'kiln is stopped at the hold');
  expect(held).toContain('push');
  expect(held).toContain('broken');
  expect(held).toContain('the server refused the upload');
  await say('retry', { name: 'kiln', why: 'try once more' });
  await until('kiln', (c) => atStation('kiln', 'published')(c) && /done/.test(c), 'kiln went on');
  expect((await say('show_work', { name: 'kiln' })).toLowerCase()).toContain('pushed again');

  text = await screen();
  expect((await say('show_work', { name: 'harbor' })).toLowerCase(), 'a work never held shows no pass').not.toMatch(
    /passed on/,
  );
  await noControls();
  expect(snapshot(dir), 'nothing in the folder is rewritten').toEqual(before);
});

test('interview-5e2bc4e1: stage 3 pass-shown', async () => {
  await ensureOpen();
  steps({
    'lilac/push': [{ verdict: 'broken', note: 'the disk was full' }],
    'onyx/push': [{ verdict: 'broken', note: 'the disk was slow' }, { note: 'pushed onyx' }],
  });
  for (const w of ['lilac', 'amber', 'onyx']) {
    await say('order_work', { kind: 'post', name: w, about: `why ${w}` });
    await until(w, (c) => atStation(w, 'reviewing')(c) && waitsOnMaya(c), `${w} waits`);
    await say('yes', { name: w });
  }

  // Stopped at the hold, and not yet passed.
  const held = await until('lilac', atStation('lilac', 'hold'), 'lilac is stopped at the hold');
  expect(held).toContain('the disk was full');
  expect(held).not.toMatch(/passed on/);
  await until('onyx', atStation('onyx', 'hold'), 'onyx is stopped at the hold');

  // The owner tells Claude to pass it on.
  await say('pass', { name: 'lilac' });
  await until('lilac', (c) => atStation('lilac', 'published')(c) && /done/.test(c), 'lilac is at the last station');
  const passed = (await say('show_work', { name: 'lilac' })).toLowerCase();
  expect(passed, 'lilac shows that it was passed on').toMatch(/passed on/);
  expect(passed, 'the line says from the hold to the station it went to').toMatch(
    /passed on[\s\S]{0,60}hold[\s\S]{0,60}published/,
  );
  // The steps it went through are still shown above the line.
  const line = passed.search(/passed on/);
  for (const s of ['write', 'lint', 'read', 'push']) {
    const i = passed.indexOf(s);
    expect(i, `step ${s} is still shown`).toBeGreaterThanOrEqual(0);
    expect(i, `step ${s} is above the line`).toBeLessThan(line);
  }
  expect(passed.indexOf('the disk was full'), 'the note of the step is above the line').toBeLessThan(line);

  // A work that was never held shows no such line, and a retried one is not shown as passed.
  await screen();
  expect((await say('show_work', { name: 'amber' })).toLowerCase()).not.toMatch(/passed on/);
  await say('retry', { name: 'onyx', why: 'try once more' });
  await until('onyx', (c) => atStation('onyx', 'published')(c) && /done/.test(c), 'onyx went on after a retry');
  const retried = (await say('show_work', { name: 'onyx' })).toLowerCase();
  expect(retried).toContain('pushed onyx');
  expect(retried).not.toMatch(/passed on/);
  await noControls();
});
