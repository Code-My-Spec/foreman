// The journey interview-7f43417e, one test per stage, named "interview-7f43417e: stage N <id>".
// Each test starts the Foreman program the way a person types `foreman`: a process in a folder, with a home
// folder of its own and none of the four settings, and reads the lines it prints. The board is then looked
// at in the browser at the address it printed.
import { test, expect, type Page } from '@playwright/test';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import * as fs from 'node:fs';
import * as net from 'node:net';
import * as os from 'node:os';
import * as path from 'node:path';

const REPO = path.resolve(process.cwd(), '..'); // a walk runs in browser/
const TARGET = process.env.CARGO_TARGET_DIR ? path.resolve(REPO, process.env.CARGO_TARGET_DIR) : path.join(REPO, 'target');
const BUILT = path.join(TARGET, 'dx/foreman/debug/web');
const PROGRAM = path.join(BUILT, 'server');
const HARNESS = process.env.HARNESS ?? path.join(TARGET, 'harness/bin/harness');
const SETTINGS = ['DATABASE_URL', 'IP', 'PORT', 'DIOXUS_PUBLIC_PATH', 'HARNESS'];

const running: ChildProcess[] = [];

// Foreman's usual port is 4747, and a start with no setting takes it when it is free. The stages of this
// journey may run side by side (each as its own process), so each holds this lock from its start to its end:
// one at a time has the machine's 4747 to itself. A lock left by a crash is taken over after ten minutes.
const LOCK = path.join(os.tmpdir(), 'foreman-7f43417e-usual-port.lock');
test.beforeEach(async () => {
  test.setTimeout(900_000);
  const until = Date.now() + 800_000;
  for (;;) {
    try {
      fs.mkdirSync(LOCK);
      return;
    } catch {
      try {
        if (Date.now() - fs.statSync(LOCK).mtimeMs > 600_000) fs.rmSync(LOCK, { recursive: true, force: true });
      } catch {
        /* gone already */
      }
      if (Date.now() > until) throw new Error('the usual port stayed in use by another stage');
      await new Promise((r) => setTimeout(r, 300));
    }
  }
});
test.afterEach(async () => {
  for (const p of running.splice(0)) {
    if (p.exitCode === null) p.kill('SIGTERM');
  }
  await new Promise((r) => setTimeout(r, 1000));
  fs.rmSync(LOCK, { recursive: true, force: true });
});

function tmp(name: string): string {
  return fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), `foreman-7f43-${name}-`)));
}

// A folder that holds a factory with one line, named `line`.
function factoryFolder(line: string): string {
  const dir = tmp('factory');
  fs.writeFileSync(path.join(dir, 'step.js'), "process.stdin.on('data',()=>{});process.stdin.on('end',()=>process.stdout.write('{}'));\n");
  const factory = {
    lines: [{ name: line, stations: [{ name: 'making', worker: 'writer', buffer: 20 }, { name: 'measured' }] }],
    workers: [{ name: 'writer' }, { name: 'manager' }],
    workflows: [
      { name: 'make', steps: [{ name: 'check', actor: 'script' }] },
      { name: 'fix', steps: [{ name: 'fix', actor: 'maya' }] },
    ],
    routings: [{ kind: 'post', version: 1, operations: [{ at: 'making', run: 'make' }, { at: 'measured', produces: ['report'] }] }],
    hold: { worker: 'manager', run: 'fix' },
    hooks: { perform: [process.execPath, path.join(dir, 'step.js')], check: [], parts: [] },
    events: [],
  };
  fs.writeFileSync(path.join(dir, 'factory.json'), JSON.stringify(factory, null, 2));
  return dir;
}

type Started = { proc: ChildProcess; out: () => string; home: string };

// Types `foreman` (or the program given) in `cwd`, with a home of its own, no setting, and the harness on the PATH.
function foreman(opts: { cwd: string; args?: string[]; home?: string; env?: Record<string, string>; program?: string; onPath?: boolean }): Started {
  const home = opts.home ?? tmp('home');
  const env: Record<string, string> = {};
  // What a person's shell gives it: none of the settings, and nothing of the tools that run this test.
  const ours = /^(CARGO|NEXTEST|DIOXUS|RUST_BACKTRACE|RUSTUP)/;
  for (const [k, v] of Object.entries(process.env)) if (v !== undefined && !SETTINGS.includes(k) && !ours.test(k)) env[k] = v;
  env.HOME = home;
  const withHarness = opts.onPath ?? true;
  env.PATH = (withHarness ? path.dirname(HARNESS) + ':' : '') + (process.env.PATH ?? '');
  Object.assign(env, opts.env ?? {});
  const proc = spawn(opts.program ?? PROGRAM, opts.args ?? [], { cwd: opts.cwd, env });
  running.push(proc);
  let text = '';
  proc.stdout?.on('data', (d) => (text += d));
  proc.stderr?.on('data', (d) => (text += d));
  return { proc, out: () => text, home };
}

const urlOn = (text: string, word: RegExp): string | null => {
  for (const line of text.split('\n')) {
    if (word.test(line)) {
      const m = line.match(/https?:\/\/[^\s]+/);
      if (m) return m[0].replace(/[.,;)]+$/, '');
    }
  }
  return null;
};

// Waits for the two addresses: the board's and Claude Code's.
async function addresses(s: Started): Promise<{ board: string; claude: string }> {
  await expect
    .poll(() => Boolean(urlOn(s.out(), /board/i) && urlOn(s.out(), /claude/i)), {
      message: `Foreman printed the address of the board and the address Claude Code connects to; it printed: ${s.out()}`,
      timeout: 30_000,
      intervals: [250],
    })
    .toBe(true);
  return { board: urlOn(s.out(), /board/i)!, claude: urlOn(s.out(), /claude/i)! };
}

async function boardText(page: Page, board: string): Promise<string> {
  const res = await page.goto(board);
  expect(res?.ok(), `the board at ${board} opens`).toBeTruthy();
  return (await page.locator('body').innerText()).toLowerCase();
}

async function board(page: Page, address: string, line: string) {
  await expect
    .poll(async () => (await boardText(page, address)).includes(line), { message: `the board shows the line ${line}`, timeout: 30_000, intervals: [500] })
    .toBe(true);
}

const NO_FACTORY = 'No factory in this folder: tell Claude which folder to open.';

async function stopped(s: Started) {
  if (s.proc.exitCode === null) s.proc.kill('SIGTERM');
  await expect.poll(() => s.proc.exitCode !== null || s.proc.signalCode !== null, { timeout: 15_000 }).toBe(true);
}

async function otherAddress(): Promise<string | null> {
  for (const list of Object.values(os.networkInterfaces()))
    for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) return a.address;
  return null;
}

async function refused(host: string, port: number): Promise<boolean> {
  return await new Promise((resolve) => {
    const c = net.connect({ host, port, timeout: 3000 });
    c.on('connect', () => (c.destroy(), resolve(false)));
    c.on('error', () => resolve(true));
    c.on('timeout', () => (c.destroy(), resolve(true)));
  });
}

test('interview-7f43417e: stage 1 start-in-folder', async ({ page }) => {
  const dir = factoryFolder('alpha-line');
  const s = foreman({ cwd: dir });
  const a = await addresses(s);
  expect(a.board, 'the board address is on this machine only').toContain('127.0.0.1');
  expect(a.claude, 'the Claude Code address is on this machine only').toContain('127.0.0.1');
  await board(page, a.board, 'alpha-line');
});

test('interview-7f43417e: stage 2 start-in-other-folder', async ({ page }) => {
  const here = factoryFolder('origin-line');
  const there = factoryFolder('there-line');
  const s = foreman({ cwd: here, args: [there] });
  const a = await addresses(s);
  await board(page, a.board, 'there-line');
  expect(await boardText(page, a.board), "not the line of the folder it was run from").not.toContain('origin-line');
});

test('interview-7f43417e: stage 3 no-factory-says-so', async ({ page }) => {
  const empty = tmp('empty');
  const s = foreman({ cwd: empty });
  const a = await addresses(s);
  expect(s.out()).toContain(NO_FACTORY);
  const text = await boardText(page, a.board);
  expect(text).toMatch(/no (folder|factory) is open/);
  expect(s.proc.exitCode, 'it does not stop with an error').toBeNull();
});

test('interview-7f43417e: stage 4 needs-no-settings', async ({ page }) => {
  test.setTimeout(120_000);
  const dir = factoryFolder('alpha-line');
  const home = tmp('home');
  const elsewhere = tmp('elsewhere');

  // The harness is only on the PATH; the board page loads from a folder that is not the program's.
  const first = foreman({ cwd: dir, home });
  const a = await addresses(first);
  expect(new URL(a.board).port, 'its usual port is 4747').toBe('4747');
  await board(page, a.board, 'alpha-line');
  const root = await page.request.get(new URL('/', a.board).toString());
  expect(root.ok(), 'the board page loads').toBeTruthy();
  const html = await root.text();
  for (const m of html.matchAll(/(?:src|href)="(\/[^"]+)"/g)) {
    if (m[1].startsWith('/screen') || m[1].startsWith('/mcp')) continue;
    const r = await page.request.get(new URL(m[1], a.board).toString());
    expect(r.ok(), `its page file ${m[1]} loads`).toBeTruthy();
  }

  // Its own database, in .foreman under the home folder.
  const kept = path.join(home, '.foreman');
  expect(fs.existsSync(kept), 'the folder .foreman is under the home folder').toBeTruthy();
  const file = fs.readdirSync(kept).find((f) => /\.db$/.test(f));
  expect(file, 'a database is kept in .foreman').toBeTruthy();
  const made = fs.statSync(path.join(kept, file!)).birthtimeMs;
  await stopped(first);

  // A second start keeps what the first kept.
  const again = foreman({ cwd: elsewhere, home });
  await addresses(again);
  expect(fs.statSync(path.join(kept, file!)).birthtimeMs, 'the second start keeps the first one\'s database').toBe(made);
  await stopped(again);

  // Its usual port taken: a free one, and that address printed.
  const taker = net.createServer();
  await new Promise<void>((resolve, reject) => taker.once('error', reject).listen(4747, '127.0.0.1', resolve));
  try {
    const third = foreman({ cwd: dir, home: tmp('home') });
    const c = await addresses(third);
    expect(new URL(c.board).port, 'not the port that is taken').not.toBe('4747');
    expect((await page.request.get(c.board)).ok(), 'the printed address answers').toBeTruthy();
  } finally {
    taker.close();
  }
});

test('interview-7f43417e: stage 5 already-running', async ({ page }) => {
  test.setTimeout(120_000);
  const dir = factoryFolder('alpha-line');
  const home = tmp('home');
  const first = foreman({ cwd: dir, home });
  const a = await addresses(first);
  await board(page, a.board, 'alpha-line');

  const second = foreman({ cwd: tmp('empty'), home });
  await expect
    .poll(() => /already running/i.test(second.out()), { message: `it says Foreman is already running; it printed: ${second.out()}`, timeout: 30_000 })
    .toBe(true);
  const b = await addresses(second);
  expect(b, 'the same two addresses').toEqual(a);
  await expect.poll(() => second.proc.exitCode !== null, { message: 'the second one starts nothing and ends', timeout: 15_000 }).toBe(true);

  expect(first.proc.exitCode, 'the running one is still running').toBeNull();
  await board(page, a.board, 'alpha-line');
});

test('interview-7f43417e: stage 6 settings-still-work', async ({ page }) => {
  test.setTimeout(120_000);
  const dir = factoryFolder('alpha-line');
  const home = tmp('home');
  const db = path.join(tmp('db'), 'given.db');
  const bin = tmp('bin');
  const harness = path.join(bin, 'harness');
  fs.copyFileSync(HARNESS, harness);
  fs.chmodSync(harness, 0o755);
  const free = await new Promise<number>((resolve) => {
    const s = net.createServer().listen(0, '127.0.0.1', () => {
      const p = (s.address() as net.AddressInfo).port;
      s.close(() => resolve(p));
    });
  });
  const s = foreman({
    cwd: tmp('empty'),
    home,
    onPath: false,
    env: { DATABASE_URL: `sqlite:${db}?mode=rwc`, PORT: String(free), IP: '127.0.0.1', DIOXUS_PUBLIC_PATH: path.join(BUILT, 'public'), HARNESS: harness },
  });
  await expect
    .poll(async () => (await fetch(`http://127.0.0.1:${free}/health`).catch(() => null))?.ok ?? false, { message: 'it listens on the port given', timeout: 30_000 })
    .toBe(true);
  expect(fs.existsSync(db), 'it uses the database given').toBeTruthy();
  expect(fs.existsSync(path.join(home, '.foreman')), 'it did not make its own database').toBeFalsy();

  // The harness given is the one used: the PATH has none.
  const res = await page.request.post(`http://127.0.0.1:${free}/mcp`, {
    data: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'open_folder', arguments: { path: dir } } },
  });
  expect(res.ok()).toBeTruthy();
  await board(page, `http://127.0.0.1:${free}/screen`, 'alpha-line');
  void s;
});

test('interview-7f43417e: stage 7 this-machine-only', async () => {
  test.setTimeout(120_000);
  const dir = factoryFolder('alpha-line');
  const s = foreman({ cwd: dir });
  const a = await addresses(s);
  expect(a.board).toContain('127.0.0.1');
  const port = Number(new URL(a.board).port);
  const other = await otherAddress();
  if (other) {
    expect(await refused(other, port), `refused on ${other}`).toBe(true);
    // Only when the person sets the address themselves does it listen elsewhere.
    const t = foreman({ cwd: dir, env: { IP: '0.0.0.0', PORT: String(port + 1) } });
    await expect
      .poll(async () => !(await refused(other, port + 1)), { message: `listening on ${other} when set`, timeout: 30_000 })
      .toBe(true);
    void t;
  }
});

test('interview-7f43417e: stage 8 release-folder', async ({ page }) => {
  test.setTimeout(1_500_000);
  const where = (): string => spawnSync('bash', ['-c', 'command -v foreman || true'], { encoding: 'utf8' }).stdout.trim();
  const before = where();
  const built = spawnSync('just', ['release'], { cwd: REPO, encoding: 'utf8', timeout: 1_400_000 });
  expect(built.status, `one command in the justfile makes the release build: ${built.stderr}`).toBe(0);
  expect(where(), 'the command does not put foreman on the PATH').toBe(before);

  const made = path.join(REPO, 'dist/foreman');
  expect(fs.existsSync(path.join(made, 'foreman')), 'the folder holds the program').toBeTruthy();
  expect(fs.existsSync(path.join(made, 'public')), 'and its page files').toBeTruthy();

  const copy = path.join(tmp('copy'), 'foreman-copy');
  fs.cpSync(made, copy, { recursive: true });
  const dir = factoryFolder('alpha-line');
  // The checkout is out of reach: no harness on the PATH, no setting.
  const s = foreman({ cwd: dir, program: path.join(copy, 'foreman'), onPath: false });
  const a = await addresses(s);
  await board(page, a.board, 'alpha-line');
});
