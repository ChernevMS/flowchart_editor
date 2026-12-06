import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const read = (f) => fs.readFileSync(f, 'utf8');
const { version } = JSON.parse(read('package.json'));
assert.equal(JSON.parse(read('package-lock.json')).version, version);
assert.equal(JSON.parse(read('src-tauri/tauri.conf.json')).version, '../package.json');
const cargo = read('src-tauri/Cargo.toml').match(/^version = "([^"]+)"/m)[1];
assert.equal(cargo, version);
assert.ok(
  read('src-tauri/Cargo.lock').includes('name = "flowchart-editor"\nversion = "' + version + '"')
);
if (process.env.GITHUB_REF_TYPE === 'tag') assert.equal(process.env.GITHUB_REF_NAME, 'v' + version);
const generated = read('editor.html');
execFileSync(process.execPath, ['scripts/build.mjs']);
assert.equal(read('editor.html'), generated, 'Rebuild editor.html and commit the result.');
const dictionary = JSON.parse(read('locales/en.json'));
const requireKey = (key) =>
  assert.ok(Object.hasOwn(dictionary, key), 'Missing translation: ' + key);
for (const f of fs.readdirSync('src').filter((f) => f.endsWith('.js'))) {
  const source = read('src/' + f);
  for (const m of source.matchAll(/\bt\(\s*["']([^"']+)["']/g)) requireKey(m[1]);
  execFileSync(process.execPath, ['--check', 'src/' + f]);
}
for (const m of read('src/editor.html').matchAll(/data-i18n(?:-title|-aria-label)?="([^"]+)"/g))
  requireKey(m[1]);
for (const m of (read('App.swift') + read('DraftStore.swift')).matchAll(/\btr\("([^"]+)"\)/g))
  requireKey(m[1]);
