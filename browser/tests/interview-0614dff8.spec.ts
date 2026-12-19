// The journey interview-0614dff8, one test per stage, named "interview-0614dff8: stage N <id>".
// The owner "tells Claude" through Claude's tools (POST /mcp); the screen (GET /screen) is only looked at.
// The factory folder is made here, in a temp dir, of the shape the marketing factory has: a factory.json,
// a `hooks.perform` program that does each step, and an `up` that says how many hands each worker has.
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

const KIT = [
  {
    workflow: 'draft',
    step: 'write',
    told: 'Write the post in two hundred words',
    skills: ['short-form'],
    mcp_servers: ['wordpress'],
    plugins: ['seo-pack'],
  },
  { workflow: 'review', step: 'read', told: 'Read it for tone and facts', skills: [], mcp_servers: [], plugins: [] },
];

let folder: string | undefined;
let opened = false;
let state = '';
const script: Record<string, { verdict?: string; note?: string; gate?: boolean }[]> = {};

function prepare(): string {
  if (!folder) {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'foreman-0614-'));
    state = folder + '-state';
    fs.mkdirSync(state, { recursive: true });
    fs.writeFileSync(path.join(folder, 'factory.json'), JSON.stringify(FACTORY(folder), null, 2));
    fs.writeFileSync(path.join(folder, 'step.js'), STEP_JS);
    fs.writeFileSync(path.join(folder, 'up'), UP, { mode: 0o755 });
    fs.writeFileSync(path.join(folder, 'foreman-kit.json'), JSON.stringify(KIT, null, 2));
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

const WORKS = [
  'rose', 'sage', 'teal', 'wren', 'mica', 'ember', 'harbor', 'ivory', 'jade', 'quartz', 'kiln', 'lilac', 'opal',
];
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

async function waitUntilStarted(work: string, step: string) {
  await expect
    .poll(() => ran(work, step), { message: `the factory starts ${work} at ${step}`, timeout: 30_000 })
    .toBeGreaterThan(0);
}

// ---- the stages ----------------------------------------------------------------------------------

test('interview-0614dff8: stage 1 open-folder', async () => {
  const dir = prepare();

  // A folder with no factory.json is refused, saying why, and the screen shows no factory.
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'foreman-0614-empty-'));
  const refused = await tell('open_folder', { path: empty });
  expect(refused.refused, 'a folder with no factory.json is refused').toBe(true);
  expect(refused.text.toLowerCase()).toContain('factory.json');
  let text = await screen();
  for (const n of ['drafting', 'reviewing', 'publishing', 'triaging']) {
    expect(text, `no factory is shown: ${n}`).not.toContain(n);
  }

  // The owner tells Claude the folder; the screen shows the factory as it is.
  const before = snapshot(dir);
  await say('open_folder', { path: dir });
  opened = true;
  text = await screen();
  for (const n of ['content', 'support']) expect(text, `line ${n}`).toContain(n);
  for (const n of ['drafting', 'reviewing', 'publishing', 'published', 'triaging', 'resolved']) {
    expect(text, `station ${n}`).toContain(n);
  }
  for (const n of ['writer', 'checker', 'shipper', 'sorter', 'manager']) expect(text, `worker ${n}`).toContain(n);
  // The steps inside a station are shown once the stations are opened (they are folded away until then).
  const withSteps = await page.evaluate(() => {
    document.querySelectorAll('details').forEach((d) => (d.open = true));
    return document.body.innerText.toLowerCase();
  });
  for (const n of ['write', 'lint', 'read', 'push', 'confirm']) expect(withSteps, `step ${n}`).toContain(n);
  // The rail shows where the line sends work back, once each.
  expect(text.match(/rejected/g)?.length, 'the rail shows rejected').toBe(1);
  expect(text.match(/failed/g)?.length, 'the rail shows failed once: publishing back to reviewing').toBe(1);
  // The hold.
  expect(text).toMatch(/hold/);
  expect(text).toContain('manager');
  await noControls();

  // Nothing in the folder is rewritten.
  await screen();
  expect(snapshot(dir), 'nothing in the folder is rewritten').toEqual(before);
});

test('interview-0614dff8: stage 2 give-work', async () => {
  await ensureOpen();
  steps({
    'rose/write': [{ gate: true }],
    'sage/write': [{ gate: true }],
    'teal/write': [{ gate: true }],
    'mica/sort': [{ gate: true }],
  });
  try {
    // A refused order shows no new work.
    const noKind = await tell('order_work', { name: 'ghost', about: 'a post about nothing' });
    expect(noKind.refused, 'an order with no kind is refused').toBe(true);
    const unknown = await tell('order_work', { kind: 'sonnet', name: 'ghost', about: 'a post about nothing' });
    expect(unknown.refused, 'an unknown kind is refused').toBe(true);
    expect(unknown.text.toLowerCase(), 'it says which kinds there are').toContain('post');
    expect(unknown.text.toLowerCase()).toContain('ticket');
    const noName = await tell('order_work', { kind: 'post', about: 'a post about nothing' });
    expect(noName.refused, 'an order with no name is refused').toBe(true);
    expect(await screen()).not.toContain('ghost');

    // Many pieces of work at once.
    await say('order_work', { kind: 'post', name: 'rose', about: 'why roses' });
    await say('order_work', { kind: 'post', name: 'sage', about: 'why sage' });
    await say('order_work', { kind: 'post', name: 'teal', about: 'why teal' });
    await say('order_work', { kind: 'ticket', name: 'mica', about: 'a customer cannot log in' });
    await say('order_work', { kind: 'post', name: 'wren', about: 'why wrens' });

    // Under that name, at the first station of its kind's route, and the factory starts on it.
    for (const w of ['rose', 'sage', 'teal']) {
      await until(w, atStation(w, 'drafting'), 'it is at the first station of the post route');
      await waitUntilStarted(w, 'write');
    }
    await until('mica', atStation('mica', 'triaging'), 'it is at the first station of the ticket route');
    await waitUntilStarted('mica', 'sort');

    // The screen lists every one with its station and whether it waits on the owner.
    const wren = await until('wren', atStation('wren', 'reviewing'), 'it reached reviewing');
    expect(wren).toMatch(/waiting on/);
    await screen();
    for (const w of ['rose', 'sage', 'teal', 'mica']) {
      expect(await cardOf(w), `${w} does not wait on the owner`).not.toMatch(/waiting on/);
    }
    await noControls();
  } finally {
    for (const w of ['rose', 'sage', 'teal']) release(w, 'write');
    release('mica', 'sort');
  }
});

test('interview-0614dff8: stage 3 steps-done', async () => {
  await ensureOpen();
  steps({
    'ember/write': [{ verdict: 'done', note: 'wrote the draft', gate: true }],
    'ember/lint': [{ verdict: 'done', note: 'lint passed' }],
  });
  await say('order_work', { kind: 'post', name: 'ember', about: 'why embers' });
  try {
    await until('ember', atStation('ember', 'drafting'), 'it is at its first station');
    await waitUntilStarted('ember', 'write');

    // The chat's Claude does no step of an agent or a script itself.
    const claimed = await tell('answer', { name: 'ember', outcome: 'done', note: 'I did it' });
    expect(claimed.refused, 'a step reported for a step that is not the work\'s current one is refused').toBe(true);
    const yes = await tell('yes', { name: 'ember' });
    expect(yes.refused).toBe(true);
    await until('ember', atStation('ember', 'drafting'), 'the work is unmoved');
    await screen();
    expect(await cardOf('ember')).not.toContain('i did it');
  } finally {
    release('ember', 'write');
  }

  // The folder's own step program did the steps: the work is at the next station, each step shown.
  await until('ember', (c) => where(c, 'ember') === 'reviewing', 'the work moved by itself to the next station');
  // Each step it went through, and how it ended, is in what Claude is told of the work.
  const told = (await say('show_work', { name: 'ember' })).toLowerCase();
  expect(told).toContain('wrote the draft');
  expect(told).toContain('lint passed');
  expect(told).toMatch(/write/);
  expect(told).toMatch(/done/);
  expect(ran('ember', 'write')).toBe(1);

  await noControls();
});

test('interview-0614dff8: stage 4 owner-step', async () => {
  await ensureOpen();
  steps({
    'ivory/write': [{ note: 'first draft' }, { note: 'second draft', gate: true }],
  });
  await say('order_work', { kind: 'post', name: 'harbor', about: 'why harbors' });
  await say('order_work', { kind: 'post', name: 'ivory', about: 'why ivory' });

  // The work waits on the person, with their name, and no sign the step ended.
  const waiting = await until(
    'harbor',
    (c) => atStation('harbor', 'reviewing')(c) && waitsOnMaya(c),
    'it waits on maya at reviewing',
  );
  expect(waiting).not.toMatch(/done by maya/);
  const wants = (await say('waiting')).toLowerCase();
  expect(wants).toContain('harbor');
  expect(wants).toContain('read');

  // It stays there, whatever else Claude says.
  await say('show_work', { name: 'harbor' });
  await say('waiting');
  await say('order_work', { kind: 'ticket', name: 'mica', about: 'another ticket' }).catch(() => undefined);
  const still = await until('harbor', (c) => atStation('harbor', 'reviewing')(c) && waitsOnMaya(c), 'it stays');
  expect(still).not.toContain('looks right to me');

  // The owner answers yes: the step is done by that person, with their answer under it, and the work moves on.
  await say('answer', { name: 'harbor', outcome: 'done', note: 'looks right to me' });
  const yesCard = await until(
    'harbor',
    (c) => atStation('harbor', 'published')(c) && /done/.test(c),
    'the work is done and moved on',
  );
  expect(yesCard).toMatch(/done/);
  const answered = (await say('show_work', { name: 'harbor' })).toLowerCase();
  expect(answered, 'the answer is kept with the step').toContain('looks right to me');
  expect(answered).toContain('read');

  // No, with a reason: the work goes back where the line says.
  await until('ivory', (c) => atStation('ivory', 'reviewing')(c) && waitsOnMaya(c), 'ivory waits on maya');
  await say('no', { name: 'ivory', why: 'tone is flat' });
  await until('ivory', (c) => atStation('ivory', 'drafting')(c), 'the work is back at drafting');
  expect((await say('show_work', { name: 'ivory' })).toLowerCase(), 'the answer is kept with the step').toContain(
    'tone is flat',
  );
  release('ivory', 'write', 1);
  await noControls();
});

test('interview-0614dff8: stage 5 send-back-run', async () => {
  await ensureOpen();
  steps({
    'jade/push': [{ verdict: 'failed', note: 'link check failed' }, { note: 'pushed' }],
    'kiln/push': [{ verdict: 'broken', note: 'the server refused the upload' }, { note: 'pushed again', gate: true }],
    'lilac/push': [{ verdict: 'broken', note: 'the disk was full' }],
  });
  await say('order_work', { kind: 'post', name: 'quartz', about: 'why quartz' });
  await say('order_work', { kind: 'post', name: 'jade', about: 'why jade' });

  // A station the work was never sent back from shows no send-back.
  await until('quartz', (c) => atStation('quartz', 'reviewing')(c) && waitsOnMaya(c), 'quartz waits');
  await say('yes', { name: 'quartz' });
  const clean = await until('quartz', atStation('quartz', 'published'), 'quartz went straight through');
  expect(clean).not.toMatch(SENT_BACK);

  // A step ends in an outcome the line sends back: the work is back where the line says.
  await until('jade', (c) => atStation('jade', 'reviewing')(c) && waitsOnMaya(c), 'jade waits');
  await say('yes', { name: 'jade' });
  await expect
    .poll(async () => (await say('show_work', { name: 'jade' })).toLowerCase(), {
      message: "jade's push failed",
      timeout: 30_000,
      intervals: [300, 500, 1000],
    })
    .toContain('link check failed');
  // The step is the owner's again only once the factory has put it back in her hands: what waits on the
  // owner lists jade again, after the failed push.
  await expect
    .poll(async () => (await say('waiting')).toLowerCase(), {
      message: 'the step of jade is open again for the owner',
      timeout: 30_000,
      intervals: [300, 500, 1000],
    })
    .toContain('jade');
  await until(
    'jade',
    (c) => waitsOnMaya(c) && atStation('jade', 'reviewing')(c),
    'jade is back at reviewing, waiting on maya again',
  );
  const kept = (await say('show_work', { name: 'jade' })).toLowerCase();
  for (const s of ['write', 'lint', 'read', 'push']) expect(kept, `what was done is still kept: ${s}`).toContain(s);
  // And the work goes forward again from there.
  await say('yes', { name: 'jade' });
  await until('jade', (c) => atStation('jade', 'published')(c) && /done/.test(c), 'jade went on');
  expect((await say('show_work', { name: 'jade' })).toLowerCase()).toContain('link check failed');

  // A step ends in a way the line has no send-back for: the work stops at the hold.
  for (const w of ['kiln', 'lilac']) {
    await say('order_work', { kind: 'post', name: w, about: `why ${w}` });
    await until(w, (c) => atStation(w, 'reviewing')(c) && waitsOnMaya(c), `${w} waits`);
    await say('yes', { name: w });
  }
  const held = await until('kiln', atStation('kiln', 'hold'), 'kiln is stopped at the hold');
  expect(held).toContain('push');
  expect(held).toContain('broken');
  expect(held).toContain('the server refused the upload');

  // Send it back where it was.
  await say('retry', { name: 'kiln', why: 'try once more' });
  await until('kiln', atStation('kiln', 'publishing'), 'kiln is back at publishing');
  release('kiln', 'push', 1);
  await until('kiln', atStation('kiln', 'published'), 'kiln went on');

  // Or pass it on.
  await until('lilac', atStation('lilac', 'hold'), 'lilac is stopped at the hold');
  await say('pass', { name: 'lilac' });
  await until('lilac', atStation('lilac', 'published'), 'lilac was passed on');
  await noControls();
});

test('interview-0614dff8: stage 6 work-done', async () => {
  await ensureOpen();
  steps({
    'opal/write': [{ note: 'wrote opal' }],
    'opal/lint': [{ note: 'opal lint ok' }],
    'opal/push': [{ note: 'opal pushed' }],
    'opal/confirm': [{ note: 'opal live' }],
  });
  await say('order_work', { kind: 'post', name: 'opal', about: 'why opal' });
  await until('opal', (c) => atStation('opal', 'reviewing')(c) && waitsOnMaya(c), 'opal waits on maya');
  await say('answer', { name: 'opal', outcome: 'done', note: 'ship it' });

  const done = await until(
    'opal',
    (c) => atStation('opal', 'published')(c) && /done/.test(c),
    'opal is done at the last station',
  );
  expect(done).toMatch(/done/);
  await expect
    .poll(async () => (await say('show_work', { name: 'opal' })).toLowerCase(), {
      message: 'what was done is kept',
      timeout: 30_000,
      intervals: [300, 500, 1000],
    })
    .toContain('opal live');
  const told = (await say('show_work', { name: 'opal' })).toLowerCase();
  for (const s of ['write', 'lint', 'read', 'push', 'confirm']) expect(told, `step ${s} is kept`).toContain(s);
  for (const note of ['wrote opal', 'opal lint ok', 'ship it', 'opal pushed', 'opal live']) {
    expect(told, `its note: ${note}`).toContain(note);
  }
  expect(done, 'no step is left to do').not.toMatch(/waiting|working/);
  await noControls();

  // It stays on the screen, done, whatever else is said.
  await say('waiting');
  const later = await until('opal', atStation('opal', 'published'), 'opal stays at the last station');
  expect(later).not.toMatch(/waiting|working/);
  await noControls();
});
