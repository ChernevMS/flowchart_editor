import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const dir = process.argv[2];
const version = JSON.parse(fs.readFileSync('package.json')).version;
const tag = process.env.GITHUB_REF_TYPE === 'tag' ? process.env.GITHUB_REF_NAME : null;
if (tag && tag !== 'v' + version) throw Error('Release tag must match package.json');
if (!dir) process.exit(0);
const names = fs
  .readdirSync(dir)
  .filter((n) => n !== 'SHA256SUMS')
  .sort();
for (const type of [
  'macOS-arm64.dmg',
  'macOS-x86_64.dmg',
  'macOS-universal.dmg',
  '.exe',
  '.msi',
  '.deb',
  '.rpm',
  '.AppImage',
  'editor.html'
]) {
  if (!names.some((n) => n.endsWith(type))) throw Error('Missing release asset: ' + type);
}
for (const n of names)
  if (n !== 'editor.html' && !n.includes(version)) throw Error('Invalid asset version: ' + n);
const checksums = [];
for (const name of names) {
  const hash = crypto.createHash('sha256');
  for await (const chunk of fs.createReadStream(path.join(dir, name))) hash.update(chunk);
  checksums.push(hash.digest('hex') + '  ' + name);
}
fs.writeFileSync(path.join(dir, 'SHA256SUMS'), checksums.join('\n') + '\n');
