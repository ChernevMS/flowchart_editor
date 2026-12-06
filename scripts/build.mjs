import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n?/g, '\n');
const sourceOrder = [
  'platform',
  'localization',
  'model',
  'geometry',
  'validation',
  'state',
  'history',
  'pathfinding',
  'routing',
  'render',
  'inspector',
  'commands',
  'workspace',
  'autosave',
  'session',
  'interaction',
  'files',
  'bootstrap'
];
const translations = Object.fromEntries(
  ['ru', 'en'].map((lang) => [lang, JSON.parse(read('locales/' + lang + '.json'))])
);
const keys = (d) => Object.keys(d).sort().join(',');
if (keys(translations.ru) !== keys(translations.en)) throw new Error('Locale keys differ');
for (const key of Object.keys(translations.en)) {
  const params = (value) =>
    [...new Set(JSON.stringify(value).match(/\{\w+\}/g) ?? [])].sort().join(',');
  if (params(translations.en[key]) !== params(translations.ru[key]))
    throw new Error('Mismatched parameters: ' + key);
}
const script =
  "'use strict';\n" +
  'const translations=' +
  JSON.stringify(translations) +
  ';\n' +
  sourceOrder.map((name) => read('src/' + name + '.js')).join('\n');
const digest = crypto.createHash('sha256').update(script).digest('base64');
const csp =
  "default-src 'none'; script-src 'sha256-" +
  digest +
  "'; style-src 'unsafe-inline'; img-src data: blob:; frame-src 'self' about:; base-uri 'none'; form-action 'none'; object-src 'none'";
const html = read('src/editor.html')
  .replace('<head>', '<head>\n<meta http-equiv="Content-Security-Policy" content="' + csp + '">')
  .replace('/* SCRIPT */', () => script);
fs.writeFileSync(path.join(root, 'editor.html'), html);
fs.mkdirSync(path.join(root, 'build/web'), { recursive: true });
const desktopHTML = html.replace(
  "default-src 'none'; script-src",
  "default-src 'none'; connect-src ipc: http://ipc.localhost; script-src"
);
fs.writeFileSync(path.join(root, 'build/web/index.html'), desktopHTML);

fs.mkdirSync(path.join(root, 'build/pages'), { recursive: true });
fs.writeFileSync(path.join(root, 'build/pages/index.html'), html);
fs.writeFileSync(path.join(root, 'build/pages/.nojekyll'), '');
