// The journey interview-dedd660c, one test per stage, named "interview-dedd660c: stage N <id>".
// The plugin, the marketplace and the README are files in the repo; each test reads them as they stand.
import { test, expect } from '@playwright/test';
import * as fs from 'node:fs';
import * as path from 'node:path';

const REPO = path.resolve(process.cwd(), '..'); // a walk runs in browser/
const PLUGIN = path.join(REPO, 'plugin');
const ADDRESS = 'http://127.0.0.1:4747/mcp';

function readText(file: string, what: string): string {
  expect(fs.existsSync(file), `${what} is there (${path.relative(REPO, file)})`).toBe(true);
  return fs.readFileSync(file, 'utf8');
}

function readJson(file: string, what: string): any {
  const text = readText(file, what);
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new Error(`${what} is JSON: ${e}`);
  }
}

const pluginFile = () => readJson(path.join(PLUGIN, '.claude-plugin', 'plugin.json'), 'the plugin description');
const settingFile = () => readJson(path.join(PLUGIN, '.mcp.json'), 'the setting that points at Foreman');

// The servers named in the setting, whether it keeps them under `mcpServers` or at the top.
function servers(setting: any): Record<string, any> {
  return setting && typeof setting.mcpServers === 'object' && setting.mcpServers !== null ? setting.mcpServers : setting;
}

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

test('interview-dedd660c: stage 1 plugin-points-at-foreman', async () => {
  expect(fs.existsSync(PLUGIN), 'the folder `plugin` is in the repo').toBe(true);
  expect(pluginFile().name, 'the plugin is named foreman').toBe('foreman');
  const list = servers(settingFile());
  const names = Object.keys(list);
  expect(names.length, 'the setting names one server').toBe(1);
  expect(names[0].toLowerCase(), 'the server is Foreman').toBe('foreman');
  expect(list[names[0]].url, 'the server is at the address Foreman keeps on this machine').toBe(ADDRESS);
});

test('interview-dedd660c: stage 2 plugin-holds-nothing-else', async () => {
  expect(fs.existsSync(PLUGIN), 'the folder `plugin` is in the repo').toBe(true);
  const files = filesUnder(PLUGIN);
  expect(files, 'the plugin holds its description and the setting, and nothing else').toEqual(
    ['.claude-plugin/plugin.json', '.mcp.json'],
  );
  const list = servers(settingFile());
  for (const [name, server] of Object.entries<any>(list)) {
    expect(server.command, `the server ${name} has no command that starts Foreman`).toBeUndefined();
  }
});

test('interview-dedd660c: stage 3 plugin-says-what-foreman-is', async () => {
  const description = pluginFile().description;
  expect(typeof description, 'the plugin has a description').toBe('string');
  const lines = (description as string).split('\n').filter((l) => l.trim() !== '');
  expect(lines.length, 'the description is one or two lines').toBeGreaterThanOrEqual(1);
  expect(lines.length, 'the description is one or two lines').toBeLessThanOrEqual(2);
  expect(description, 'it says what Foreman is').toMatch(/foreman/i);
  expect(description, 'it says to start it by typing `foreman`').toMatch(/(type|typing)\s+`?foreman`?/i);
  expect(description, 'it says in a folder that holds a factory').toMatch(/folder/i);
  expect(description, 'it says in a folder that holds a factory').toMatch(/factory/i);
});

test('interview-dedd660c: stage 4 no-foreman-no-tools', async () => {
  expect(fs.existsSync(PLUGIN), 'the folder `plugin` is in the repo').toBe(true);
  const list = servers(settingFile());
  expect(Object.keys(list).length, 'the setting names the one server').toBe(1);
  const server = Object.values<any>(list)[0];
  expect(server.url, 'the server is only an address, at http://127.0.0.1:4747/mcp').toBe(ADDRESS);
  expect(server.command, 'nothing is started: the server has no command').toBeUndefined();
  expect(server.args, 'nothing is started: the server has no arguments').toBeUndefined();
  const plugin = pluginFile();
  expect(plugin.hooks, 'nothing is started: the plugin has no hooks').toBeUndefined();
  expect(plugin.mcpServers, 'the plugin names its server in one place only').toBeUndefined();
});

test('interview-dedd660c: stage 5 repo-is-a-marketplace', async () => {
  const market = readJson(path.join(REPO, '.claude-plugin', 'marketplace.json'), 'the marketplace list');
  expect(market.name, 'the marketplace is named foreman').toBe('foreman');
  expect(Array.isArray(market.plugins), 'the marketplace has a list of plugins').toBe(true);
  expect(market.plugins.length, 'the list holds exactly one plugin').toBe(1);
  const entry = market.plugins[0];
  expect(entry.name, 'the plugin in the list is foreman').toBe('foreman');
  expect(typeof entry.source, 'the plugin is a folder of this repo').toBe('string');
  expect(path.resolve(REPO, entry.source), 'the plugin is the one in the folder `plugin`').toBe(PLUGIN);
});

test('interview-dedd660c: stage 6 readme-says-how', async () => {
  const readme = readText(path.join(REPO, 'README.md'), 'the README');
  expect(readme, 'it says to type `foreman`').toMatch(/`foreman`/);
  expect(readme, 'it says in a folder that holds a factory').toMatch(/folder[^\n]*factory|factory[^\n]*folder/i);
  expect(readme, 'it says the marketplace command').toMatch(/\/plugin marketplace add\s+\S+/);
  expect(readme, 'it says to install the plugin').toMatch(/\/plugin install\s+\S+/);
  const portLine = readme.split('\n').find((l) => /4747/.test(l));
  expect(portLine, 'it has a line that names port 4747').toBeTruthy();
  expect(portLine, 'the line says that port is to be freed').toMatch(/free/i);
});
