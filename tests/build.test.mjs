import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

test('Windows line endings produce the same HTML and a valid inline CSP hash', () => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flowchart-build-'));
  try {
    for (const folder of ['src', 'locales', 'scripts']) fs.mkdirSync(path.join(dir, folder));
    fs.copyFileSync(path.join(root, 'scripts/build.mjs'), path.join(dir, 'scripts/build.mjs'));
    for (const folder of ['src', 'locales'])
      for (const file of fs.readdirSync(path.join(root, folder))) {
        const source = fs.readFileSync(path.join(root, folder, file), 'utf8');
        fs.writeFileSync(path.join(dir, folder, file), source.replace(/\r?\n/g, '\r\n'));
      }
    execFileSync(process.execPath, [path.join(dir, 'scripts/build.mjs')]);
    const out = fs.readFileSync(path.join(dir, 'editor.html'), 'utf8');
    assert.equal(out, fs.readFileSync(path.join(root, 'editor.html'), 'utf8'));
    const script = out.match(/<script>([\s\S]+)<\/script>/)[1];
    assert.ok(
      out.includes("'sha256-" + createHash('sha256').update(script).digest('base64') + "'")
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
