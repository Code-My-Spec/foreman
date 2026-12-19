// The journey interview-d7e76682, one test per stage, named "interview-d7e76682: stage N <id>".
// The owner "tells Claude" through Claude's tools (POST /mcp); the screen (GET /screen) is only looked at.
// The factory folder is made here, in a temp dir, of the shape the marketing factory has: a factory.json,
// a `hooks.perform` program that does each step, and an `up` that says how many hands each worker has.
// Each stage runs alone, on an empty database.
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

// ---- the folder -----------------------------------------------------------------------------

type Factory = Record<string, unknown>;

const FACTORY = (dir: string, more = false): Factory => ({
  lines: [
    {
      name: 'content',
      stations: [
        { name: 'drafting', worker: 'writer' },
        ...(more ? [{ name: 'proofing', worker: 'editor' }] : []),
        { name: 'reviewing', worker: 'checker', buffer: 20 },
        { name: 'publishing', worker: 'shipper' },
        { name: 'published' },
      ],
    },
    { name: 'support', stations: [{ name: 'triaging', worker: 'sorter' }, { name: 'resolved' }] },
  ],
  workers: [
    { name: 'writer' },
    ...(more ? [{ name: 'editor' }] : []),
    { name: 'checker' },
    { name: 'shipper' },
    { name: 'sorter' },
    { name: 'manager' },
  ],
  workflows: [
    {
      name: 'draft',
      steps: [
        { name: 'write', actor: 'agent' },
        { name: 'lint', actor: 'script', on: { failed: 'write' } },
      ],
    },
    ...(more ? [{ name: 'proof', steps: [{ name: 'proofread', actor: 'script' }] }] : []),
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
        ...(more ? [{ at: 'proofing', run: 'proof' }] : []),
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
// note, when it says nothing); anyone else's step is not done yet. What it keeps is kept beside the folder.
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
  fs.mkdirSync(state, { recursive: true });
  const id = traveler.key + '/' + step.name;
  fs.appendFileSync(path.join(state, 'ran.log'), id + '\\n');
  const n = fs.readFileSync(path.join(state, 'ran.log'), 'utf8').split('\\n').filter((l) => l === id).length - 1;
  let script = {};
  try { script = JSON.parse(fs.readFileSync(path.join(state, 'script.json'), 'utf8')); } catch (e) {}
  const out = (script[id] || [])[n] || {};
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
"$H" work --url "http://127.0.0.1:$(cat plant.db.port)" --name test --free writer=5 --free editor=5 --free checker=5 --free shipper=5 --free sorter=2 --free manager=1
`;

function makeFolder(): { dir: string; state: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'foreman-d7e7-'));
  const state = dir + '-state';
  fs.mkdirSync(state, { recursive: true });
  fs.writeFileSync(path.join(dir, 'factory.json'), JSON.stringify(FACTORY(dir), null, 2));
  fs.writeFileSync(path.join(dir, 'step.js'), STEP_JS);
  fs.writeFileSync(path.join(dir, 'up'), UP, { mode: 0o755 });
  fs.writeFileSync(path.join(state, 'script.json'), '{}');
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

// The text of `text` from the first `from` on, to `to` if it is there.
function order(text: string, names: string[], what: string) {
  let last = -1;
  for (const n of names) {
    const i = text.indexOf(n, last + 1);
    expect(i, `${what}: ${n} is shown, after the one before it`).toBeGreaterThan(last);
    last = i;
  }
}

// ---- the stages ----------------------------------------------------------------------------------

test('interview-d7e76682: stage 1 no-line-in-chat', async () => {
  // With no folder open the screen shows no line and tells the owner to open a factory folder.
  const empty = await screen();
  expect(empty, 'the owner is told to open a factory folder').toMatch(/open a factory folder/);
  await noControls();

  // None of the line-building tools is a tool: each is refused as no such tool, and the screen is unchanged.
  const asked: [string, Record<string, unknown>][] = [
    ['add_line', { name: 'Content' }],
    ['remove_line', { name: 'Content' }],
    ['add_worker', { name: 'Quill', person: false }],
    ['add_station', { line: 'Content', name: 'Drafting', worker: 'Quill' }],
    ['remove_station', { line: 'Content', name: 'Drafting' }],
    ['move_station', { line: 'Content', name: 'Drafting', position: 1 }],
    ['set_station_worker', { line: 'Content', station: 'Drafting', worker: 'Quill' }],
    ['add_workflow', { name: 'draft-flow' }],
    ['add_step', { workflow: 'draft-flow', name: 'write', actor: 'agent', position: 1 }],
    ['remove_step', { workflow: 'draft-flow', step: 'write' }],
    ['add_routing', { kind: 'post', version: 1, operations: [{ at: 'Drafting', run: 'draft-flow' }] }],
    ['set_send_back', { kind: 'post', version: 1, station: 'Reviewing', outcome: 'rejected', goes_to: 'Drafting' }],
    ['set_step_send_back', { workflow: 'draft-flow', step: 'write', outcome: 'failed', goes_to: 'write' }],
    ['set_hold', { worker: 'Quill', run: 'draft-flow' }],
  ];
  for (const [tool, args] of asked) {
    const r = await tell(tool, args);
    expect(r.refused, `${tool} is refused`).toBe(true);
    expect(r.text.toLowerCase(), `${tool} is refused as no such tool`).toMatch(/no (such )?tool/);
    expect(await screen(), `the screen is unchanged by ${tool}`).toBe(empty);
  }
  await noControls();
});

test('interview-d7e76682: stage 2 folder-line-shown', async () => {
  const { dir } = makeFolder();

  // A folder with no factory.json is refused, saying why, and nothing in it is rewritten.
  const bare = fs.mkdtempSync(path.join(os.tmpdir(), 'foreman-d7e7-bare-'));
  fs.writeFileSync(path.join(bare, 'notes.txt'), 'not a factory');
  const bareBefore = snapshot(bare);
  const refused = await tell('open_folder', { path: bare });
  expect(refused.refused, 'a folder with no factory.json is refused').toBe(true);
  expect(refused.text.toLowerCase(), 'it says why').toContain('factory.json');
  expect(snapshot(bare), 'nothing in the folder is rewritten').toEqual(bareBefore);

  // The owner tells Claude the folder; the screen shows the factory as the folder's factory.json says it.
  const before = snapshot(dir);
  await say('open_folder', { path: dir });
  let text = await screen();
  order(text, ['content', 'drafting', 'reviewing', 'publishing', 'published'], 'the content line');
  order(text, ['support', 'triaging', 'resolved'], 'the support line');
  for (const n of ['writer', 'checker', 'shipper', 'sorter', 'manager']) expect(text, `worker ${n}`).toContain(n);
  // The steps are folded away until the stations are opened.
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
  expect(snapshot(dir), 'nothing in the folder is rewritten').toEqual(before);

  // The owner edits factory.json and tells Claude to open it again: the screen shows the line as it now reads.
  expect(text).not.toContain('proofing');
  expect(text).not.toContain('editor');
  fs.writeFileSync(path.join(dir, 'factory.json'), JSON.stringify(FACTORY(dir, true), null, 2));
  await say('open_folder', { path: dir });
  text = await screen();
  order(text, ['content', 'drafting', 'proofing', 'reviewing', 'publishing', 'published'], 'the edited content line');
  expect(text, 'the new worker').toContain('editor');
  // The steps are folded away until the stations are opened.
  const withNewSteps = await page.evaluate(() => {
    document.querySelectorAll('details').forEach((d) => (d.open = true));
    return document.body.innerText.toLowerCase();
  });
  expect(withNewSteps, 'the new step').toContain('proofread');
  await noControls();
});

test('interview-d7e76682: stage 3 desk-kept', async () => {
  const { dir, state } = makeFolder();
  fs.writeFileSync(
    path.join(state, 'script.json'),
    JSON.stringify({
      'kiln/push': [{ verdict: 'broken', note: 'the server refused the upload' }, { note: 'pushed again' }],
      'lilac/push': [{ verdict: 'broken', note: 'the disk was full' }],
    }),
  );
  await say('open_folder', { path: dir });

  const WORKS = ['harbor', 'ivory', 'kiln', 'lilac'];
  const STATIONS = ['drafting', 'reviewing', 'publishing', 'published', 'triaging', 'resolved', 'hold'];
  const cardOf = (name: string) => cardNow(page, name, STATIONS);
  const where = (card: string, name: string) => {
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
  };
  const until = async (name: string, ok: (card: string) => boolean, why: string) => {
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
  };
  const at = (name: string, station: string) => (c: string) => where(c, name) === station;
  const waitsOnMaya = (c: string) => /waiting on[\s\S]{0,30}maya/.test(c);

  // Order a piece of work, and say what is waiting.
  await say('order_work', { kind: 'post', name: 'harbor', about: 'why harbors' });
  await say('order_work', { kind: 'post', name: 'ivory', about: 'why ivory' });
  await until('harbor', (c) => at('harbor', 'reviewing')(c) && waitsOnMaya(c), 'harbor waits on maya at reviewing');
  await until('ivory', (c) => at('ivory', 'reviewing')(c) && waitsOnMaya(c), 'ivory waits on maya at reviewing');
  const waiting = (await say('waiting')).toLowerCase();
  expect(waiting).toContain('harbor');
  expect(waiting).toContain('ivory');

  // Answer a step that is the owner's.
  await say('answer', { name: 'harbor', outcome: 'done', note: 'looks right to me' });
  await until('harbor', (c) => at('harbor', 'published')(c) && /done/.test(c), 'harbor is done and moved on');
  const answered = (await say('show_work', { name: 'harbor' })).toLowerCase();
  expect(answered, 'the answer is kept with the step').toContain('looks right to me');
  for (const s of ['write', 'lint', 'read']) expect(answered, `step ${s} is kept`).toContain(s);

  // Say no with a reason.
  await say('no', { name: 'ivory', why: 'tone is flat' });
  await until('ivory', (c) => at('ivory', 'drafting')(c), 'ivory is back at drafting');
  expect((await say('show_work', { name: 'ivory' })).toLowerCase(), 'the reason is kept with the step').toContain(
    'tone is flat',
  );

  // Say yes; a step that ends where the line has no send-back stops at the hold.
  for (const w of ['kiln', 'lilac']) {
    await say('order_work', { kind: 'post', name: w, about: `why ${w}` });
    await until(w, (c) => at(w, 'reviewing')(c) && waitsOnMaya(c), `${w} waits on maya`);
    await say('yes', { name: w });
  }
  const held = await until('kiln', at('kiln', 'hold'), 'kiln is stopped at the hold');
  expect(held).toContain('push');
  expect(held).toContain('broken');
  expect(held).toContain('the server refused the upload');

  // Retry a held work.
  await say('retry', { name: 'kiln', why: 'try once more' });
  await until('kiln', (c) => at('kiln', 'published')(c) && /done/.test(c), 'kiln went on after the retry');
  expect((await say('show_work', { name: 'kiln' })).toLowerCase()).toContain('pushed again');

  // Pass one on.
  await until('lilac', at('lilac', 'hold'), 'lilac is stopped at the hold');
  await say('pass', { name: 'lilac' });
  await until('lilac', at('lilac', 'published'), 'lilac was passed on');
  await noControls();
});
