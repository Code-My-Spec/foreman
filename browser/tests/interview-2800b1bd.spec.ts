// The journey interview-2800b1bd, one test per stage, named "interview-2800b1bd: stage N <id>".
// The plugin, its skill and the README are files in the repo; each test reads them as they stand.
import { test, expect } from '@playwright/test';
import * as fs from 'node:fs';
import * as path from 'node:path';

const REPO = path.resolve(process.cwd(), '..'); // a walk runs in browser/
const PLUGIN = path.join(REPO, 'plugin');
const SKILL = path.join(PLUGIN, 'skills', 'setup', 'SKILL.md');

function readText(file: string, what: string): string {
  expect(fs.existsSync(file), `${what} is there (${path.relative(REPO, file)})`).toBe(true);
  return fs.readFileSync(file, 'utf8');
}

// The skill as its frontmatter and its body.
function skill(): { front: string; body: string } {
  const text = readText(SKILL, 'the setup skill');
  const parts = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  expect(parts, 'the skill begins with its name and description between `---` lines').toBeTruthy();
  return { front: parts![1], body: parts![2] };
}

// One field of the frontmatter, whether written on its line or folded over the indented lines under it.
function field(front: string, key: string): string {
  const lines = front.split(/\r?\n/);
  const at = lines.findIndex((l) => l.startsWith(`${key}:`));
  if (at < 0) return '';
  const value = [lines[at].slice(key.length + 1)];
  for (const line of lines.slice(at + 1)) {
    if (line.trim() !== '' && !/^\s/.test(line)) break;
    value.push(line);
  }
  return value
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[>|][+-]?\s*/, '')
    .replace(/^(["'])(.*)\1$/, '$2');
}

// Words as a reader takes them: no bold marks, quote or list marks, and no line wrapping.
function plain(text: string): string {
  return text
    .replace(/\*\*/g, '')
    .replace(/^[ \t]*(>|[-*+]|\d+\.)[ \t]+/gm, '')
    .replace(/’/g, "'")
    .replace(/\s+/g, ' ');
}

const said = () => plain(skill().body);

// Every file under `dir`, each named by its path from `root` (the folder first asked about).
function filesUnder(dir: string, root: string = dir): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...filesUnder(full, root));
    else out.push(path.relative(root, full));
  }
  return out.sort();
}

test('interview-2800b1bd: stage 1 plugin-has-setup-skill', async () => {
  const skills = path.join(PLUGIN, 'skills');
  expect(fs.existsSync(skills), 'the plugin has a skill (plugin/skills)').toBe(true);
  expect(fs.readdirSync(skills), 'the plugin has exactly one skill, setup').toEqual(['setup']);
  const { front } = skill();
  expect(field(front, 'name'), 'the skill is named setup').toBe('setup');
  const description = plain(field(front, 'description'));
  expect(description, 'the description is about Foreman tools').toMatch(/Foreman/);
  expect(description, 'it says it is for when there are no Foreman tools').toMatch(
    /(\bno\b|\bnot\b|n't\b|\bwithout\b|\bmissing\b)[^.]*\btools\b|\btools\b[^.]*(\bnot\b|n't\b|\bmissing\b|\babsent\b|\bunavailable\b)/i,
  );
  expect(description, 'it says it is for when the person asks').toMatch(/\bask(s|ed|ing)?\b/i);
  expect(description, 'it says asks how to set Foreman up').toMatch(
    /how\b[^.]*\bset(s|ting)?[ -](Foreman[ -]up|up[ -]Foreman)/i,
  );
});

test('interview-2800b1bd: stage 2 setup-says-how-to-install', async () => {
  const body = said();
  expect(body, 'it says Foreman runs on this machine').toMatch(/Foreman runs\b/i);
  expect(body, 'it says this machine').toMatch(/this machine/i);
  expect(body, 'it says a Mac with Apple silicon').toMatch(/Mac with Apple silicon/i);
  expect(body, 'it says for now').toMatch(/for now/i);
  expect(body, 'it gives the install command').toContain('brew install code-my-spec/tap/foreman');
  expect(body, 'on any other machine').toMatch(/(other|another) (machine|computer)|anything else|elsewhere|otherwise/i);
  expect(body, 'it says Foreman does not run there yet').toMatch(/(does not|doesn't) (yet )?run\b[^.]*\byet\b|(does not|doesn't) yet run\b/i);
  expect(body, 'it says not to try to install it there').toMatch(/(\bnot\b|n't\b|\bnever\b)[^.]*\binstall/i);
});

test('interview-2800b1bd: stage 3 setup-says-how-to-start', async () => {
  const body = said();
  expect(body, 'it says to type `foreman`').toMatch(/\b(type|typing)\b[^.]{0,20}?\bforeman\b/i);
  expect(body, 'in a folder that holds a factory').toMatch(/folder (that|which) holds (a|the) factory/i);
  expect(body, 'it says this prints').toMatch(/\bprint(s|ed)?\b/i);
  expect(body, 'it prints the board address').toMatch(/board('s)? address|address (of|for) the board/i);
  expect(body, 'and the address Claude Code uses').toMatch(
    /address(es)?\b[^.]*Claude Code (uses|will use)|Claude Code('s)? address/i,
  );
  expect(body, 'it says the plugin looks at port 4747').toMatch(/plugin looks (at|on|for)\b[^.]*\bport `?4747/i);
  expect(body, 'the Foreman tools then appear').toMatch(/\btools\b[^.]*\bappear|\bappear[^.]*\btools\b/i);
  expect(body, "the plugin's server is reconnected").toMatch(/\breconnect/i);
  expect(body, 'with `/mcp`').toMatch(/(^|[\s`(])\/mcp(?![\w/])/);
  expect(body, 'if the tools do not appear').toMatch(/\bif\b|\bunless\b|\botherwise\b/i);
});

test('interview-2800b1bd: stage 4 setup-asks-before-running', async () => {
  const body = said();
  expect(body, 'it says Claude may run them').toMatch(/\bmay\b/i);
  expect(body, 'the brew command').toMatch(/\bbrew\b/);
  expect(body, 'and start `foreman`').toMatch(/\bstart\b[^.]*\bforeman\b/i);
  expect(body, 'after asking the person').toMatch(
    /after (asking|you ask|you have asked)|\bask[^.]*\b(first|before)\b|\b(first|before)\b[^.]*\bask/i,
  );
  expect(body, 'and never without asking').toMatch(/(\bnever\b|\bnot\b|n't\b)[^.]*without (first )?asking/i);
  expect(body, 'when the current folder holds no factory').toMatch(
    /(holds?|has) no factory|no factory in|(does not|doesn't) (hold|have) a factory|without a factory/i,
  );
  expect(body, 'Claude asks which folder holds it').toMatch(/\bask\b[^.]*which folder/i);
  expect(body, 'and starts `foreman` there').toMatch(
    /\bstart[^.]*\b(there|in (that|the) folder)\b|\bthere\b[^.]*\bstart|\bin that folder\b[^.]*\bstart/i,
  );
});

test('interview-2800b1bd: stage 5 plugin-holds-pointer-and-setup', async () => {
  expect(filesUnder(PLUGIN), 'the folder `plugin` holds these three files and nothing else').toEqual([
    '.claude-plugin/plugin.json',
    '.mcp.json',
    'skills/setup/SKILL.md',
  ]);
  const plugin = JSON.parse(readText(path.join(PLUGIN, '.claude-plugin', 'plugin.json'), 'the plugin description'));
  expect(plugin.description, 'the description is unchanged').toBe(
    "Foreman is a board that shows a factory's line and tools that let Claude Code run it.\nStart it by typing `foreman` in a folder that holds a factory.",
  );
  expect(plugin.hooks, 'nothing runs by itself: no hooks').toBeUndefined();
  expect(plugin.mcpServers, 'nothing runs by itself: no other server').toBeUndefined();
  expect(skill().front, 'nothing runs by itself: the skill has no hooks').not.toMatch(/^hooks:/m);
  const setting = JSON.parse(readText(path.join(PLUGIN, '.mcp.json'), 'the server setting'));
  expect(setting, 'the server setting is unchanged').toEqual({
    mcpServers: { foreman: { type: 'http', url: 'http://127.0.0.1:4747/mcp' } },
  });
});

test('interview-2800b1bd: stage 6 repo-lists-no-marketplace', async () => {
  expect(
    fs.existsSync(path.join(REPO, '.claude-plugin', 'marketplace.json')),
    'the repo has no .claude-plugin/marketplace.json',
  ).toBe(false);
  expect(
    fs.existsSync(path.join(PLUGIN, '.claude-plugin', 'plugin.json')),
    'the plugin stays in the folder `plugin`',
  ).toBe(true);
});

test('interview-2800b1bd: stage 7 readme-adds-from-codemyspec', async () => {
  const readme = readText(path.join(REPO, 'README.md'), 'the README');
  const add = readme.indexOf('/plugin marketplace add Code-My-Spec/plugins');
  const install = readme.indexOf('/plugin install foreman@codemyspec');
  expect(add, 'it says `/plugin marketplace add Code-My-Spec/plugins`').toBeGreaterThanOrEqual(0);
  expect(install, 'and then `/plugin install foreman@codemyspec`').toBeGreaterThan(add);
  expect(readme, "it no longer adds this repo's own marketplace").not.toMatch(
    /marketplace add\s+Code-My-Spec\/foreman(?![\w-])/,
  );
  expect(readme, "it no longer installs from this repo's own marketplace").not.toMatch(/foreman@foreman(?![\w-])/);
  expect(readme, 'how to start Foreman stays').toContain('Type `foreman` in a folder that holds a factory.');
  expect(readme, 'the port 4747 line stays').toContain(
    'The plugin looks at port 4747, so free that port if Foreman prints another address.',
  );
});
