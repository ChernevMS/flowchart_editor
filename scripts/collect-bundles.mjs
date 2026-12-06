import fs from 'node:fs';
import path from 'node:path';
const version = JSON.parse(fs.readFileSync('package.json')).version;
const kinds = process.platform === 'win32' ? ['msi', 'nsis'] : ['deb', 'rpm', 'appimage'];
const dest = 'build/artifacts';
fs.mkdirSync(dest, { recursive: true });
for (const kind of kinds) {
  const root = path.join('src-tauri/target/release/bundle', kind);
  const ext = { nsis: '.exe', appimage: '.AppImage' }[kind] || '.' + kind;
  const names = fs.readdirSync(root).filter((n) => n.endsWith(ext));
  if (!names.length) throw Error('Missing ' + kind);
  for (const n of names) {
    if (!n.includes(version)) throw Error('Unexpected bundle version: ' + n);
    fs.copyFileSync(path.join(root, n), path.join(dest, n));
  }
}
