import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';

const ctx = vm.createContext({ document: { getElementById: () => null }, Blob });
const run = (s) => vm.runInContext(s, ctx);
ctx.native = null;
ctx.navigator = { language: 'en-US' };
ctx.translations = Object.fromEntries(
  ['ru', 'en'].map((lang) => [
    lang,
    JSON.parse(fs.readFileSync(new URL('../locales/' + lang + '.json', import.meta.url)))
  ])
);
for (const name of ['localization', 'model', 'geometry', 'validation', 'pathfinding', 'routing'])
  run(fs.readFileSync(new URL('../src/' + name + '.js', import.meta.url), 'utf8'));
test('old single-sheet projects migrate and broken references are rejected', () => {
  assert.equal(run("normalizedProject(example('main')).version"), 2);
  assert.throws(() => run("normalized({...empty(),edges:[{id:'z',from:'absent'}]})"));
  assert.throws(() => run('normalized({...empty(),rows:-1})'));
});
test('geometric overlap and a point junction are distinguished', () => {
  assert.equal(run('segmentContact([0,0],[0,5],[0,3],[0,8]).length'), 2);
  assert.equal(run('segmentContact([0,0],[0,5],[-3,2],[3,2]).length'), 1);
});
test('staggered barriers require turns beyond the old candidate family', () => {
  const result = run(`(()=>{
    const boxes=[{left:180,right:240,top:-1,bottom:700},{left:360,right:440,top:250,bottom:1076},
      {left:520,right:580,top:-1,bottom:700}];
    const route=()=>obstacleRoute([80,510],[670,510],boxes,[],()=>false);
    const p=route();
    return {points:p.length,stable:JSON.stringify(p)===JSON.stringify(route()),
      clear:p.slice(1).every((b,i)=>{const a=p[i];return (a[0]===b[0]||a[1]===b[1]) &&
       !boxes.some(r=>Math.max(a[0],b[0])>r.left&&Math.min(a[0],b[0])<r.right&&
       Math.max(a[1],b[1])>r.top&&Math.min(a[1],b[1])<r.bottom);})};
  })()`);
  assert.ok(result.points >= 6);
  assert.ok(result.stable && result.clear);
});
test('bounded dense routing keeps the source project intact', () => {
  const result = run(
    `(()=>{
    const model=example('main');
    for (let i=0;i<450;i++) model.edges.push({...model.edges[i%8],id:'extra'+i});
    const before=JSON.stringify(model);
    state=model;useGrid();const cache=paths();routeConflicts(cache);
    return cache.incomplete && JSON.stringify(state)===before;
  })()`.replace('state=model', 'globalThis.state=model')
  );
  assert.ok(result);
});
test('export falls back to compact JSON when indentation would exceed the import limit', () => {
  const sandbox = vm.createContext({
    Blob,
    MAX_PROJECT_BYTES: 38,
    project: { version: 2, active: 's', sheets: [] },
    t: (key) => key,
    showMacNotice: (message) => {
      throw Error(message);
    }
  });
  const source = fs.readFileSync(new URL('../src/files.js', import.meta.url), 'utf8');
  vm.runInContext(source.slice(0, source.indexOf('function download(')), sandbox);
  let saved;
  sandbox.download = (_, data) => {
    saved = data;
  };
  vm.runInContext('saveProjectFile()', sandbox);
  assert.equal(saved, JSON.stringify(sandbox.project));
});
