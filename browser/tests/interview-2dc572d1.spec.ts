// The journey interview-2dc572d1, one test per stage, named "interview-2dc572d1: stage N".
// The owner "tells Claude" by Claude's tools (POST /mcp); the screen (GET /screen) is only looked at.
// There are no givens for this journey: a stage run alone first says what the stages before it said,
// on an empty database; run together, each of those is said once.
import { test, expect, type Page } from '@playwright/test';
import { slide } from '../world';

let page: Page;
test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
});
// With SLIDES_DIR set (`just demo`), each stage leaves a picture of its last page.
test.afterEach(async ({}, info) => slide(page, info));

let rpcId = 0;
async function say(page: Page, tool: string, args: Record<string, unknown>) {
  const res = await page.request.post('/mcp', {
    data: { jsonrpc: '2.0', id: ++rpcId, method: 'tools/call', params: { name: tool, arguments: args } },
  });
  expect(res.ok(), `${tool} answered`).toBeTruthy();
  const body = await res.json();
  expect(body.error, `${tool} error`).toBeUndefined();
  expect(body.result?.isError, `${tool} refused`).toBeFalsy();
}

async function openScreen(page: Page) {
  const res = await page.goto('/screen');
  expect(res?.ok(), 'the screen is there').toBeTruthy();
}

// What the owner says in each stage, in order.
const said: Record<number, () => Promise<void>> = {
  1: async () => {
    await say(page, 'add_line', { name: 'Content' });
    await say(page, 'add_worker', { name: 'Quill', person: false });
    await say(page, 'add_worker', { name: 'Maya', person: true });
    await say(page, 'add_worker', { name: 'Pusher', person: false });
    await say(page, 'add_station', { line: 'Content', name: 'Drafting', worker: 'Quill' });
    await say(page, 'add_station', { line: 'Content', name: 'Reviewing', worker: 'Maya' });
    await say(page, 'add_station', { line: 'Content', name: 'Publishing', worker: 'Pusher' });
    await say(page, 'add_workflow', { name: 'draft-flow' });
    await say(page, 'add_workflow', { name: 'review-flow' });
    await say(page, 'add_workflow', { name: 'publish-flow' });
    await say(page, 'add_step', { workflow: 'draft-flow', name: 'write', actor: 'agent', position: 1 });
    await say(page, 'add_step', { workflow: 'review-flow', name: 'read', actor: 'maya', position: 1 });
    await say(page, 'add_step', { workflow: 'publish-flow', name: 'push', actor: 'script', position: 1 });
    await say(page, 'add_routing', {
      kind: 'post',
      version: 1,
      operations: [
        { at: 'Drafting', run: 'draft-flow' },
        { at: 'Reviewing', run: 'review-flow' },
        { at: 'Publishing', run: 'publish-flow' },
      ],
    });
    await say(page, 'set_told', { workflow: 'draft-flow', step: 'write', text: 'Write the post from the brief' });
    await say(page, 'set_told', { workflow: 'review-flow', step: 'read', text: 'Read it for tone and facts' });
    await say(page, 'set_told', { workflow: 'publish-flow', step: 'push', text: 'Put it on the blog' });
  },
  2: async () => {
    await say(page, 'set_kit', {
      workflow: 'draft-flow',
      step: 'write',
      skills: ['tone-guide'],
      mcp_servers: ['wordpress'],
      plugins: ['seo-pack'],
    });
  },
  3: async () => {
    await say(page, 'move_station', { line: 'Content', name: 'Publishing', position: 2 });
    await say(page, 'add_worker', { name: 'Ravi', person: true });
    await say(page, 'set_station_worker', { line: 'Content', station: 'Reviewing', worker: 'Ravi' });
    await say(page, 'set_told', { workflow: 'draft-flow', step: 'write', text: 'Write the post in two hundred words' });
    await say(page, 'set_kit', {
      workflow: 'draft-flow',
      step: 'write',
      skills: ['short-form'],
      mcp_servers: ['wordpress'],
      plugins: ['seo-pack'],
    });
  },
  4: async () => {
    await say(page, 'set_send_back', {
      kind: 'post',
      version: 1,
      station: 'Reviewing',
      outcome: 'rejected',
      goes_to: 'Drafting',
    });
  },
  5: async () => {
    await say(page, 'add_worker', { name: 'Sorter', person: false });
    await say(page, 'add_line', { name: 'Support' });
    await say(page, 'add_station', { line: 'Support', name: 'Triaging', worker: 'Sorter' });
  },
};

const done = new Set<number>();
// Says what the stages before n said, each once.
async function before(n: number) {
  for (let i = 1; i < n; i++) {
    if (!done.has(i)) {
      await said[i]();
      done.add(i);
    }
  }
}
async function own(n: number) {
  await before(n);
  if (!done.has(n)) {
    await said[n]();
    done.add(n);
  }
}

// The text of each named station's card, in the order the stations are shown.
async function cards(page: Page, names: string[]) {
  const text = await page.locator('body').innerText();
  const starts = names.map((n) => text.indexOf(n));
  names.forEach((n, i) => expect(starts[i], `station ${n} is shown`).toBeGreaterThanOrEqual(0));
  for (let i = 1; i < starts.length; i++) {
    expect(starts[i], `${names[i]} comes after ${names[i - 1]}`).toBeGreaterThan(starts[i - 1]);
  }
  const other = text.indexOf('Other lines');
  const hold = text.indexOf('Hold');
  const last = starts[starts.length - 1];
  const stops = [other, hold].filter((x) => x > last);
  const end = stops.length ? Math.min(...stops) : text.length;
  const out: Record<string, string> = {};
  names.forEach((n, i) => {
    out[n] = text.slice(starts[i], i + 1 < names.length ? starts[i + 1] : end);
  });
  return out;
}

async function noControls(page: Page) {
  const n = await page
    .locator('button, input, select, textarea, form, a, [role=button], [role=link], [contenteditable=true]')
    .count();
  expect(n, 'the screen offers no button, field or link').toBe(0);
}

test('interview-2dc572d1: stage 1 describe-work', async () => {
  await openScreen(page);
  await own(1);

  await openScreen(page);
  const c = await cards(page, ['Drafting', 'Reviewing', 'Publishing']);
  expect(c['Drafting']).toMatch(/agent/i);
  expect(c['Drafting']).toContain('Write the post from the brief');
  expect(c['Reviewing']).toMatch(/human/i);
  expect(c['Reviewing']).toMatch(/maya/i);
  expect(c['Reviewing']).toContain('Read it for tone and facts');
  expect(c['Publishing']).toMatch(/script/i);
  expect(c['Publishing']).toContain('Put it on the blog');
  await noControls(page);
});

test('interview-2dc572d1: stage 2 agent-tools', async () => {
  await openScreen(page);
  await own(2);
  await openScreen(page);
  const c = await cards(page, ['Drafting', 'Reviewing', 'Publishing']);
  for (const w of ['tone-guide', 'wordpress', 'seo-pack']) {
    expect(c['Drafting']).toContain(w);
    expect(c['Reviewing']).not.toContain(w);
    expect(c['Publishing']).not.toContain(w);
  }
});

test('interview-2dc572d1: stage 3 correct-line', async () => {
  await openScreen(page);
  await own(3);
  await openScreen(page);
  const c = await cards(page, ['Drafting', 'Publishing', 'Reviewing']);
  expect(c['Drafting']).toContain('Write the post in two hundred words');
  expect(c['Drafting']).not.toContain('Write the post from the brief');
  expect(c['Drafting']).toContain('short-form');
  expect(c['Drafting']).not.toContain('tone-guide');
  expect(c['Reviewing']).toContain('Ravi');
  const text = await page.locator('body').innerText();
  expect(text).not.toMatch(/(^|[^a-z])(agreed|approved|confirmed|signed off|is right)([^a-z]|$)/i);
  await noControls(page);
});

test('interview-2dc572d1: stage 4 send-back', async () => {
  await openScreen(page);
  await own(4);
  await openScreen(page);
  const c = await cards(page, ['Drafting', 'Publishing', 'Reviewing']);
  expect(c['Reviewing']).toMatch(/sent back|goes back|back to/i);
  expect(c['Reviewing']).toContain('Drafting');
  expect(c['Drafting']).not.toMatch(/sent back|goes back|back to/i);
  expect(c['Publishing']).not.toMatch(/sent back|goes back|back to/i);
});

test('interview-2dc572d1: stage 5 many-lines', async () => {
  await openScreen(page);
  await own(5);
  await openScreen(page);
  let text = await page.locator('body').innerText();
  expect(text).toContain('Triaging');
  expect(text).toContain('Content');
  expect(text).not.toContain('Drafting');
  await noControls(page);

  await say(page, 'show_line', { name: 'Content' });
  await openScreen(page);
  text = await page.locator('body').innerText();
  expect(text).toContain('Drafting');
  expect(text).toContain('Reviewing');
  expect(text).toContain('Publishing');
  expect(text).toContain('Support');
  expect(text).not.toContain('Triaging');
  await noControls(page);
});

test('interview-2dc572d1: stage 6 full-factory', async () => {
  await openScreen(page);
  await before(6);
  for (const w of ['Scout', 'Writer', 'Designer', 'Analyst', 'Ops']) {
    await say(page, 'add_worker', { name: w, person: false });
  }
  await say(page, 'add_worker', { name: 'Director', person: true });
  await say(page, 'add_line', { name: 'Research' });
  await say(page, 'add_line', { name: 'Campaigns' });
  await say(page, 'add_line', { name: 'Reporting' });
  await say(page, 'add_station', { line: 'Research', name: 'Scouting', worker: 'Scout' });
  await say(page, 'add_station', { line: 'Research', name: 'Briefing', worker: 'Director' });
  await say(page, 'add_station', { line: 'Campaigns', name: 'Copywriting', worker: 'Writer' });
  await say(page, 'add_station', { line: 'Campaigns', name: 'Artwork', worker: 'Designer' });
  await say(page, 'add_station', { line: 'Reporting', name: 'Measuring', worker: 'Analyst' });
  await say(page, 'add_workflow', { name: 'scout-flow' });
  await say(page, 'add_workflow', { name: 'brief-flow' });
  await say(page, 'add_workflow', { name: 'copy-flow' });
  await say(page, 'add_step', { workflow: 'scout-flow', name: 'search', actor: 'agent', position: 1 });
  await say(page, 'add_step', { workflow: 'brief-flow', name: 'decide', actor: 'director', position: 1 });
  await say(page, 'add_step', { workflow: 'copy-flow', name: 'compose', actor: 'agent', position: 1 });
  await say(page, 'add_routing', {
    kind: 'research',
    version: 1,
    operations: [
      { at: 'Scouting', run: 'scout-flow' },
      { at: 'Briefing', run: 'brief-flow' },
    ],
  });
  await say(page, 'add_routing', { kind: 'campaign', version: 1, operations: [{ at: 'Copywriting', run: 'copy-flow' }] });
  await say(page, 'add_routing', { kind: 'report', version: 1, operations: [{ at: 'Measuring', run: 'scout-flow' }] });
  await say(page, 'set_hold', { worker: 'Ops', run: 'scout-flow' });
  await say(page, 'show_line', { name: 'Research' });

  await openScreen(page);
  const text = await page.locator('body').innerText();
  for (const n of ['Research', 'Campaigns', 'Reporting', 'Scouting', 'Briefing', 'Scout', 'Director', 'Ops']) {
    expect(text, `${n} is shown`).toContain(n);
  }
  expect(text).toMatch(/line/i);
  expect(text).toMatch(/station/i);
  expect(text).toMatch(/who does it/i);
  expect(text).toMatch(/hold/i);
  await noControls(page);
});
