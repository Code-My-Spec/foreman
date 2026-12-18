// The journey interview-2ad0650a, one test per stage, named "interview-2ad0650a: stage N <id>".
// The owner "tells Claude" through Claude's tools (POST /mcp); the screen (GET /screen) is only looked at.
// A factory that is already running is made here, as the folder's own `./up` makes it: a harness serve and
// a harness work in the folder, on the folder's plant.db. Foreman is started here too, as many times as a
// stage needs, each on a database and a port of its own, so that a stage can stop it and see what is left.
// Each stage runs alone, on an empty database.
import { test, expect, type Page } from '@playwright/test';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import * as fs from 'node:fs';
import * as net from 'node:net';
import * as os from 'node:os';
import * as path from 'node:path';
import { slide } from '../world';

let page: Page;
test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
});
test.afterEach(async ({}, info) => {
  await slide(page, info);
  cleanup();
});

const HARNESS = process.env.HARNESS ?? '';

// ---- what a stage starts, and what is put away when it ends -------------------------------------

const spawned: ChildProcess[] = [];
const folders: string[] = [];

function cleanup() {
  for (const c of spawned.splice(0)) {
    try {
      c.kill('SIGKILL');
    } catch {}
  }
  for (const dir of folders.splice(0)) {
    for (const pid of harnessIn(dir)) {
      try {
        process.kill(pid, 'SIGKILL');
      } catch {}
    }
  }
}

function alive(pid: number | undefined): boolean {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

// The pids of every harness serve and harness work whose working folder is `dir`.
function harnessIn(dir: string): number[] {
  const lines = spawnSync('ps', ['-axo', 'pid=,command='], { encoding: 'utf8' }).stdout.split('\n');
  const pids: number[] = [];
  for (const l of lines) {
    const m = l.trim().match(/^(\d+)\s+(.*)$/);
    if (m && /\/harness (serve|work)( |$)/.test(m[2])) pids.push(Number(m[1]));
  }
  if (pids.length === 0) return [];
  const looked = spawnSync('/usr/sbin/lsof', ['-a', '-d', 'cwd', '-Fpn', '-p', pids.join(',')], { encoding: 'utf8' });
  if (looked.error) throw new Error(`lsof could not be run: ${looked.error.message}`);
  const out = looked.stdout ?? '';
  const real = fs.realpathSync(dir);
  const found: number[] = [];
  let pid = 0;
  for (const l of out.split('\n')) {
    if (l.startsWith('p')) pid = Number(l.slice(1));
    else if (l.startsWith('n') && l.slice(1) === real) found.push(pid);
  }
  return found;
}

async function answers(port: number): Promise<boolean> {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/travelers`, { signal: AbortSignal.timeout(2000) });
    return r.ok;
  } catch {
    return false;
  }
}

async function freePort(): Promise<number> {
  return await new Promise((resolve) => {
    const s = net.createServer().listen(0, '127.0.0.1', () => {
      const p = (s.address() as net.AddressInfo).port;
      s.close(() => resolve(p));
    });
  });
}

function portOf(dir: string): number {
  return Number(fs.readFileSync(path.join(dir, 'plant.db.port'), 'utf8').trim());
}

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

// Does one step: an agent's or a script's step is done; anyone else's is not done yet.
const STEP_JS = `
let raw = '';
process.stdin.on('data', (d) => (raw += d));
process.stdin.on('end', () => {
  const { step } = JSON.parse(raw);
  if (step.actor !== 'agent' && step.actor !== 'script') {
    process.stdout.write('{}');
    return;
  }
  process.stdout.write(JSON.stringify({ verdict: 'done', note: step.name + ' ended' }));
});
`;

function makeFolder(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'foreman-2ad0-'));
  folders.push(dir);
  fs.writeFileSync(path.join(dir, 'factory.json'), JSON.stringify(FACTORY(dir), null, 2));
  fs.writeFileSync(path.join(dir, 'step.js'), STEP_JS);
  return dir;
}

// Everything in the folder but the factory's own database and port file, as it is.
function snapshot(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('plant.db') || e.isDirectory()) continue;
    const p = path.join(dir, e.name);
    out[e.name] = fs.readFileSync(p, 'utf8') + '@' + fs.statSync(p).mtimeMs;
  }
  return out;
}

// ---- a factory already running, as the folder's own ./up runs it ------------------------------

type Running = { dir: string; port: number; serve: ChildProcess; work: ChildProcess; pids: number[] };

async function runFactory(dir: string): Promise<Running> {
  fs.rmSync(path.join(dir, 'plant.db.port'), { force: true });
  const serve = spawn(HARNESS, ['serve', 'factory.json', '--db', 'plant.db', '--port', '0'], {
    cwd: dir,
    stdio: 'ignore',
    detached: true,
  });
  spawned.push(serve);
  await expect
    .poll(() => fs.existsSync(path.join(dir, 'plant.db.port')) && fs.readFileSync(path.join(dir, 'plant.db.port'), 'utf8').trim() !== '', {
      message: 'the factory started by hand wrote its port',
      timeout: 30_000,
    })
    .toBe(true);
  const port = portOf(dir);
  const work = spawn(
    HARNESS,
    ['work', '--url', `http://127.0.0.1:${port}`, '--name', 'test', '--free', 'writer=5', '--free', 'checker=5', '--free', 'shipper=5', '--free', 'sorter=2', '--free', 'manager=1'],
    { cwd: dir, stdio: 'ignore', detached: true },
  );
  spawned.push(work);
  await expect.poll(() => answers(port), { message: 'the factory started by hand answers', timeout: 30_000 }).toBe(true);
  return { dir, port, serve, work, pids: [serve.pid!, work.pid!] };
}

// What Foreman started in a folder: the harness programs there that are not the ones started by hand.
function startedBy(foreman: Running[] | Running | null, dir: string): number[] {
  const mine = new Set(([] as Running[]).concat(foreman ?? []).flatMap((r) => r.pids));
  return harnessIn(dir).filter((p) => !mine.has(p));
}

// ---- Foreman, started and stopped here ------------------------------------------------------

type Foreman = { base: string; child: ChildProcess; exited: Promise<void>; stop: (signal: NodeJS.Signals) => Promise<void> };

async function startForeman(): Promise<Foreman> {
  const root = path.resolve(process.cwd(), '..');
  const out = path.resolve(root, process.env.CARGO_TARGET_DIR ?? 'target', 'dx/foreman/debug/web');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'foreman-2ad0-app-'));
  const port = await freePort();
  const log = fs.openSync(path.join(tmp, 'server.log'), 'a');
  const child = spawn(path.join(out, 'server'), [], {
    env: {
      ...process.env,
      DATABASE_URL: `sqlite:${tmp}/foreman.db?mode=rwc`,
      IP: '127.0.0.1',
      PORT: String(port),
      DIOXUS_PUBLIC_PATH: path.join(out, 'public'),
    },
    stdio: ['ignore', log, log],
  });
  spawned.push(child);
  const exited = new Promise<void>((resolve) => child.once('exit', () => resolve()));
  const base = `http://127.0.0.1:${port}`;
  await expect
    .poll(
      async () => {
        try {
          return (await fetch(`${base}/health`, { signal: AbortSignal.timeout(2000) })).ok;
        } catch {
          return false;
        }
      },
      { message: 'Foreman started', timeout: 30_000 },
    )
    .toBe(true);
  const stop = async (signal: NodeJS.Signals) => {
    child.kill(signal);
    await Promise.race([exited, new Promise<void>((r) => setTimeout(r, 20_000))]);
  };
  return { base, child, exited, stop };
}

// ---- Claude's tools, and the screen -----------------------------------------------------------

let rpcId = 0;
async function tell(f: Foreman, tool: string, args: Record<string, unknown> = {}) {
  const res = await page.request.post(`${f.base}/mcp`, {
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
async function say(f: Foreman, tool: string, args: Record<string, unknown> = {}) {
  const r = await tell(f, tool, args);
  expect(r.refused, `${tool} was refused: ${r.text}`).toBe(false);
  return r.text;
}

// The screen's words, in lower case (the folder's names are all lower case).
async function screen(f: Foreman): Promise<string> {
  const res = await page.goto(`${f.base}/screen`);
  expect(res?.ok(), 'the screen is there').toBeTruthy();
  return (await page.locator('body').innerText()).toLowerCase();
}

async function noControls() {
  const n = await page
    .locator('button, input, select, textarea, form, a, [role=button], [role=link], [contenteditable=true]')
    .count();
  expect(n, 'the screen offers no button, field or link').toBe(0);
}

const NO_HARNESS = { timeout: 20_000, intervals: [200, 500, 1000] };

// ---- the stages ----------------------------------------------------------------------------------

test('interview-2ad0650a: stage 1 running-factory-kept', async () => {
  test.setTimeout(180_000);
  const dir = makeFolder();
  const running = await runFactory(dir);
  const portFile = path.join(dir, 'plant.db.port');
  const portText = fs.readFileSync(portFile, 'utf8');
  const before = snapshot(dir);

  // The owner tells Claude the folder of a factory that is already running.
  const foreman = await startForeman();
  const reply = (await say(foreman, 'open_folder', { path: dir })).toLowerCase();
  expect(reply, "Claude's reply says it is using the factory already running").toContain('using the factory already running');
  expect(reply, "Claude's reply says it started nothing").toContain('started nothing');

  // Foreman shows that factory on the screen.
  const text = await screen(foreman);
  for (const n of ['content', 'drafting', 'reviewing', 'publishing', 'published', 'support', 'triaging', 'resolved', 'writer', 'checker', 'shipper', 'sorter', 'manager']) {
    expect(text, `the screen shows ${n}`).toContain(n);
  }
  await noControls();

  // It starts no harness serve and no harness work of its own.
  expect(startedBy(running, dir), 'Foreman started no harness serve or harness work').toEqual([]);
  // The port file is not deleted, and nothing else in the folder is rewritten.
  expect(fs.existsSync(portFile), 'the port file is still there').toBe(true);
  expect(fs.readFileSync(portFile, 'utf8'), 'the port file is as it was').toBe(portText);
  expect(snapshot(dir), 'nothing else in the folder is rewritten').toEqual(before);

  // It answers that factory's work through Claude's tools.
  await say(foreman, 'order_work', { kind: 'post', name: 'harbor', about: 'why harbors' });
  await expect
    .poll(
      async () => {
        const r = await fetch(`http://127.0.0.1:${running.port}/travelers`);
        return ((await r.json()) as { key: string }[]).some((t) => t.key === 'harbor');
      },
      { message: 'the work is on the factory already running', timeout: 30_000 },
    )
    .toBe(true);
  await expect
    .poll(async () => (await say(foreman, 'waiting')).toLowerCase(), {
      message: 'harbor waits on the owner',
      timeout: 30_000,
      intervals: [300, 500, 1000],
    })
    .toContain('harbor');
  expect(startedBy(running, dir), 'still no harness of its own').toEqual([]);

  // Stopping Foreman leaves that factory running, answering on its port, with its own workers.
  await foreman.stop('SIGTERM');
  expect(foreman.child.exitCode !== null || foreman.child.signalCode !== null, 'Foreman stopped').toBe(true);
  expect(await answers(running.port), 'the factory still answers on its port').toBe(true);
  expect(fs.readFileSync(portFile, 'utf8'), 'the port file is still as it was').toBe(portText);
  expect(running.pids.every(alive), 'its serve and its workers are still running').toBe(true);
  expect(startedBy(running, dir), 'nothing of Foreman is left').toEqual([]);

  // Only when nothing answers on the port does Foreman start a factory for the folder.
  for (const c of [running.work, running.serve]) c.kill('SIGKILL');
  await expect.poll(() => answers(running.port), { message: 'nothing answers now', timeout: 20_000 }).toBe(false);
  fs.writeFileSync(portFile, portText);
  const again = await startForeman();
  await say(again, 'open_folder', { path: dir });
  const started = startedBy(running, dir);
  expect(started.length, 'with nothing answering, Foreman started a factory for the folder').toBeGreaterThanOrEqual(2);
  expect(await answers(portOf(dir)), 'and it answers on the folder\'s port').toBe(true);
  await again.stop('SIGTERM');
});

test('interview-2ad0650a: stage 2 started-factory-stops', async () => {
  test.setTimeout(240_000);

  // A factory Foreman started stops when Foreman is stopped in order.
  const first = makeFolder();
  const f1 = await startForeman();
  await say(f1, 'open_folder', { path: first });
  expect(startedBy(null, first).length, 'Foreman started a harness serve and a harness work').toBeGreaterThanOrEqual(2);
  await f1.stop('SIGTERM');
  await expect.poll(() => startedBy(null, first), { message: 'no harness is left after Foreman is stopped', ...NO_HARNESS }).toEqual([]);

  // However Foreman is stopped: killed outright, nothing is left either.
  const second = makeFolder();
  const f2 = await startForeman();
  await say(f2, 'open_folder', { path: second });
  expect(startedBy(null, second).length, 'Foreman started a harness serve and a harness work').toBeGreaterThanOrEqual(2);
  await f2.stop('SIGKILL');
  await expect.poll(() => startedBy(null, second), { message: 'no harness is left after Foreman is killed', ...NO_HARNESS }).toEqual([]);

  // Opening a different folder stops the factory Foreman started for the first one, and leaves one
  // that was already running alone.
  const third = makeFolder();
  const kept = makeFolder();
  const running = await runFactory(kept);
  const f3 = await startForeman();
  await say(f3, 'open_folder', { path: third });
  expect(startedBy(null, third).length, 'Foreman started a factory for the first folder').toBeGreaterThanOrEqual(2);
  await say(f3, 'open_folder', { path: kept });
  await expect
    .poll(() => startedBy(null, third), { message: 'the factory started for the first folder is gone', ...NO_HARNESS })
    .toEqual([]);
  expect(await answers(running.port), 'the factory already running still answers').toBe(true);
  expect(running.pids.every(alive), 'its serve and its workers are still running').toBe(true);
  expect(startedBy(running, kept), 'Foreman started nothing for it').toEqual([]);

  // The screen has no new part, button, field or link.
  await screen(f3);
  await noControls();

  // A factory Foreman did not start is never stopped by it, though Foreman stops.
  await f3.stop('SIGTERM');
  expect(await answers(running.port), 'the factory already running still answers').toBe(true);
  expect(running.pids.every(alive), 'its serve and its workers are still running').toBe(true);
});
