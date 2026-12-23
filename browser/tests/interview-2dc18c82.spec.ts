// The journey interview-2dc18c82, one test per stage, named "interview-2dc18c82: stage N <id>".
// Stage 1 reads the pins and the harness in use as files. Stage 2 orders work through Claude's tools
// (POST /mcp) and only looks at the screen (GET /screen).
import { test, expect, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { slide } from '../world';

const REPO = path.resolve(process.cwd(), '..'); // a walk runs in browser/
// The revision the app is built on: the harness it runs must be of the same one.
const NEW = fs.readFileSync(path.join(REPO, 'Cargo.lock'), 'utf8').match(/Code-My-Spec\/factory#([0-9a-f]{40})/)![1];
const OLD = '8ae55398';
const BRANCH = 'interview/interview-2dc18c82';

const read = (file: string) => fs.readFileSync(path.join(REPO, file), 'utf8');
const git = (...args: string[]) => execFileSync('git', args, { cwd: REPO, encoding: 'utf8' }).trim();

test('interview-2dc18c82: stage 1 factory-pin-moved', async () => {
  // The harness install in the justfile.
  const installs = read('justfile')
    .split('\n')
    .filter((l) => l.includes('cargo install') && l.includes('Code-My-Spec/factory'));
  expect(installs.length, 'the justfile installs the harness from the factory').toBeGreaterThan(0);
  for (const line of installs) expect(line, 'the harness install names the new revision').toContain(`--rev ${NEW} `);

  // Cargo.lock.
  const sources = read('Cargo.lock')
    .split('\n')
    .filter((l) => l.startsWith('source = ') && l.includes('Code-My-Spec/factory'));
  expect(sources.length, 'Cargo.lock names the factory').toBeGreaterThan(0);
  for (const line of sources) expect(line, 'Cargo.lock names the new revision').toContain(`#${NEW}"`);

  // None names the old one.
  for (const file of ['justfile', 'Cargo.lock', 'Cargo.toml']) {
    expect(read(file), `${file} does not name ${OLD}`).not.toContain(OLD);
  }

  // The harness in use (the one the walk hands Foreman) was built from that revision.
  const harness = process.env.HARNESS ?? path.join(REPO, 'target/harness/bin/harness');
  expect(fs.existsSync(harness), `the harness is built (${harness})`).toBe(true);
  const built = path.resolve(harness, '..', '..', '.crates.toml'); // what `cargo install --root` records
  expect(fs.existsSync(built), `cargo's record of the harness is there (${built})`).toBe(true);
  expect(fs.readFileSync(built, 'utf8'), 'the harness in use is rebuilt from the new revision').toContain(`#${NEW})`);

  // Nothing else changes. This can only be asked on the work's own branch. (The build writes
  // assets/tailwind.css itself, from the words in every file, so it is not counted.)
  if (git('rev-parse', '--abbrev-ref', 'HEAD') === BRANCH) {
    const base = git('merge-base', 'main', 'HEAD');
    const changed = git('diff', '--numstat', base, '--', '.', ':!.code_my_spec', ':!tests', ':!browser/tests', ':!assets/tailwind.css')
      .split('\n')
      .filter(Boolean)
      .sort();
    expect(changed, 'only the two pins change, one line each').toEqual(['1\t1\tCargo.lock', '1\t1\tjustfile']);
  }
});

// ---- stage 2: the folder --------------------------------------------------------------------

const FACTORY = (dir: string) => ({
  lines: [
    {
      name: 'content',
      stations: [
        { name: 'drafting', worker: 'writer', buffer: 1000 },
        { name: 'reviewing', worker: 'checker', buffer: 1000 },
        { name: 'published' },
      ],
    },
  ],
  workers: [{ name: 'writer' }, { name: 'checker' }, { name: 'manager' }],
  workflows: [
    { name: 'draft', steps: [{ name: 'write', actor: 'script' }] },
    { name: 'review', steps: [{ name: 'read', actor: 'maya' }] },
    { name: 'fix', steps: [{ name: 'fix', actor: 'maya' }] },
  ],
  routings: [
    {
      kind: 'post',
      version: 1,
      operations: [{ at: 'drafting', run: 'draft' }, { at: 'reviewing', run: 'review' }, { at: 'published' }],
    },
  ],
  hold: { worker: 'manager', run: 'fix' },
  hooks: { perform: [process.execPath, path.join(dir, 'step.js')], check: [], parts: [] },
  events: [],
});

// Does one step. It says it is running, reads what it is given to the end (as a step does), and ends.
// A work named held-<round>-<n> is held running until that round is released. A person's step is not done.
const STEP_JS = `
const fs = require('fs');
const path = require('path');
const state = __dirname + '-state';
const key = process.env.FACTORY_KEY;
if (process.env.FACTORY_STEP === 'write') fs.writeFileSync(path.join(state, 'running-' + key), '');
let raw = '';
process.stdin.on('data', (d) => (raw += d));
process.stdin.on('end', async () => {
  const { step } = JSON.parse(raw);
  if (step.actor !== 'script') {
    process.stdout.write('{}');
    return;
  }
  if (key.startsWith('held-')) {
    const gate = path.join(state, 'release-' + key.split('-')[1]);
    for (let i = 0; i < 2400 && !fs.existsSync(gate) && fs.existsSync(state); i++) {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  process.stdout.write(JSON.stringify({ verdict: 'done', note: 'written' }));
});
`;

const UP = `#!/bin/sh
# Runs the factory until you stop it.
exec harness work --free writer=500 --free checker=500 --free manager=1
`;

// How many times pieces of work are ordered at once, and how many of each are held and not.
const ROUNDS = 6;
const EACH = 12;

let rpcId = 0;
async function say(page: Page, tool: string, args: Record<string, unknown>) {
  const res = await page.request.post('/mcp', {
    data: { jsonrpc: '2.0', id: ++rpcId, method: 'tools/call', params: { name: tool, arguments: args } },
  });
  expect(res.ok(), `${tool} answered`).toBeTruthy();
  const body = await res.json();
  expect(Boolean(body.error || body.result?.isError), `${tool} was refused: ${JSON.stringify(body)}`).toBe(false);
}

// The station each named work stands under on the screen: the station name nearest, across the page, to the
// middle of the work's name. A work that is not on the screen has none.
async function stationsOf(page: Page, names: string[]): Promise<Record<string, string>> {
  return await page.evaluate((names) => {
    const all = [...document.body.querySelectorAll('*')].filter((e) => e.children.length === 0);
    const find = (word: string) => all.find((e) => (e.textContent ?? '').trim().toLowerCase() === word);
    const mid = (e: Element) => {
      const r = e.getBoundingClientRect();
      return (r.left + r.right) / 2;
    };
    const heads = ['drafting', 'reviewing', 'published'].flatMap((s) => {
      const e = find(s);
      return e ? [[s, mid(e)] as [string, number]] : [];
    });
    const out: Record<string, string> = {};
    for (const name of names) {
      const e = find(name);
      if (!e) continue;
      const at = mid(e);
      out[name] = [...heads].sort((a, b) => Math.abs(a[1] - at) - Math.abs(b[1] - at))[0]?.[0] ?? '';
    }
    return out;
  }, names);
}

test('interview-2dc18c82: stage 2 step-ends-beside-held-steps', async ({ page }, info) => {
  test.setTimeout(400_000);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'foreman-2dc1-'));
  const state = dir + '-state';
  fs.mkdirSync(state);
  fs.writeFileSync(path.join(dir, 'factory.json'), JSON.stringify(FACTORY(dir), null, 2));
  fs.writeFileSync(path.join(dir, 'step.js'), STEP_JS);
  fs.writeFileSync(path.join(dir, 'up'), UP, { mode: 0o755 });

  await say(page, 'open_folder', { path: dir });
  await page.goto('/screen');

  try {
    // Several rounds: what starts beside what is chance, and every round has to come through.
    for (let round = 0; round < ROUNDS; round++) {
      const held = Array.from({ length: EACH }, (_, i) => `held-${round}-${i}`);
      const others = Array.from({ length: EACH }, (_, i) => `free-${round}-${i}`);

      // The owner orders several pieces of work at once.
      await Promise.all(
        held.flatMap((h, i) => [h, others[i]]).map((name) => say(page, 'order_work', { kind: 'post', name, about: name })),
      );

      // The steps of some of them are running, and held.
      await expect
        .poll(() => held.filter((n) => !fs.existsSync(path.join(state, `running-${n}`))), {
          message: 'the held steps are running',
          timeout: 30_000,
        })
        .toEqual([]);

      // Every other piece moves on from its step on the screen while those are still held.
      await expect
        .poll(
          async () => {
            const at = await stationsOf(page, others);
            return others.filter((n) => at[n] !== 'reviewing').map((n) => `${n} is at ${at[n] ?? 'no station'}`);
          },
          { message: `round ${round}: every piece that is not held has moved on`, timeout: 30_000 },
        )
        .toEqual([]);
      const at = await stationsOf(page, held);
      expect(held.filter((n) => at[n] !== 'drafting'), 'the held pieces are still at their step').toEqual([]);

      if (round === ROUNDS - 1) await slide(page, info);
      fs.writeFileSync(path.join(state, `release-${round}`), '');
      await expect
        .poll(async () => Object.values(await stationsOf(page, held)).filter((s) => s === 'reviewing').length, {
          message: 'the released pieces move on',
          timeout: 30_000,
        })
        .toBe(EACH);
    }
  } finally {
    for (let round = 0; round < ROUNDS; round++) fs.writeFileSync(path.join(state, `release-${round}`), '');
  }
});
