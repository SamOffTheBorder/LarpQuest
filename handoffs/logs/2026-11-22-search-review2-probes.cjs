// Reviewer-only probes. Run from apps/web; no source or database writes.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const webRequire = createRequire(path.resolve('package.json'));
const ts = webRequire('typescript');
const cache = new Map();
const mocks = new Map();
function loadTs(file) {
  file = path.resolve(file);
  if (cache.has(file)) return cache.get(file);
  const exports = {};
  cache.set(file, exports);
  const output = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const localRequire = (name) => {
    if (mocks.has(name)) return mocks.get(name);
    if (name.startsWith('@/')) return loadTs(path.resolve('src', name.slice(2)) + '.ts');
    if (name.startsWith('.')) return loadTs(path.resolve(path.dirname(file), name) + '.ts');
    return webRequire(name);
  };
  new Function('exports', 'require', output)(exports, localRequire);
  return exports;
}

const { narrativeSearchText } = loadTs('src/lib/search/narrative.ts');
const { renderNarrativeMarkdown } = loadTs('src/lib/markdown/render-narrative.ts');
const { extractGmNotes } = loadTs('src/lib/markdown/gm-notes.ts');
const { matchRanges } = loadTs('src/lib/search/text.ts');
const { parse } = webRequire('next/dist/compiled/node-html-parser');
const normalize = (text) => text.replace(/\s+/g, ' ').trim();
const fixtures = [
  '![alt &amp;](https://example.com/x)',
  '![alt &#65; &#x4A; &#X4a; &amp;amp;](https://example.com/x)',
  '![**alt** &Amp; &AMP; &Nbsp;](https://example.com/x)',
  'Case &Amp; &Nbsp; &AMP;',
  '&APOS; &NBSP; &LT; &GT; &QUOT; &apos; &nbsp; &#X4a;',
  'Double &amp;amp; and **&amp; &#65;**',
  'Code `&amp; &#65; &Amp;`\n\n```text\n&amp; &#65;\n```',
  '[label &amp; &#65;](https://example.com)\n\n| Cell |\n| --- |\n| &amp; &#65; |',
  '**GM note:** secret &amp;\n\nPublic &amp;amp;',
];
for (const source of fixtures) {
  const extracted = normalize(narrativeSearchText(source).text);
  const rendered = normalize(parse(renderNarrativeMarkdown(extractGmNotes(source).cleanedProse)
    .replace(/<\/?pre>/g, (tag) => tag.replace('pre', 'div'))).textContent);
  assert.equal(extracted, rendered, source);
  const counts = {};
  for (const query of ['amp', 'nbsp', '65', 'A', 'J', '&']) {
    counts[query] = matchRanges(extracted, query).length;
    assert.equal(counts[query], matchRanges(rendered, query).length, `${source}: ${query}`);
  }
  console.log('PARITY PASS', JSON.stringify({ source, extracted, counts }));
}

// Execute the actual reader/scheduler with mocked hooks and highlighting.
// This tests control flow, not real browser DOM/layout behavior.
const slots = [];
let cursor = 0, effects = [], dirty = false;
const changed = (previous, deps) => !previous || deps.some((value, i) => value !== previous.deps[i]);
const react = {
  createContext: () => ({ Provider: 'Provider' }),
  useContext: () => null,
  useState(initial) {
    const i = cursor++;
    if (!(i in slots)) slots[i] = initial;
    return [slots[i], (value) => { slots[i] = typeof value === 'function' ? value(slots[i]) : value; dirty = true; }];
  },
  useRef(initial) { const i = cursor++; if (!(i in slots)) slots[i] = { current: initial }; return slots[i]; },
  useCallback(fn, deps) { const i = cursor++; if (changed(slots[i], deps)) slots[i] = { fn, deps }; return slots[i].fn; },
  useEffect(fn, deps) {
    const i = cursor++, previous = slots[i];
    if (changed(previous, deps)) effects.push(() => { previous?.cleanup?.(); slots[i] = { deps, cleanup: fn() }; });
  },
};
let now = 0, nextTimer = 0;
const timers = new Map();
global.setTimeout = (fn, delay) => { const id = ++nextTimer; timers.set(id, { fn, at: now + delay }); return id; };
global.clearTimeout = (id) => timers.delete(id);
const listeners = new Map(), scrolls = [], scans = [];
let activeMarks = 0, cleanups = 0;
function locate(url) { global.window.location = new URL(url, 'http://localhost'); }
global.window = {
  history: { replaceState(_state, _unused, url) { locate(url); }, pushState(_state, _unused, url) { locate(url); } },
  addEventListener(name, fn) { listeners.set(name, fn); },
  removeEventListener(name, fn) { if (listeners.get(name) === fn) listeners.delete(name); },
};
locate('http://localhost/stories/s?q=harbor#chapter-12');
const chapters = Object.fromEntries(['chapter-1', 'chapter-12'].map((id) => [id, {
  contains: (mark) => mark.chapter === id,
  scrollIntoView: (options) => scrolls.push({ id, ...options }),
}]));
global.document = { getElementById: (id) => chapters[id] ?? null };
mocks.set('react', react);
mocks.set('react/jsx-runtime', { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) });
mocks.set('@/lib/search/highlight', {
  highlightNarrative(_element, query) {
    scans.push(query);
    const ids = query === 'harbor' ? ['chapter-1', 'chapter-12'] : ['chapter-1', 'chapter-12', 'chapter-12'];
    const matches = ids.map((chapter) => [{ chapter, dataset: {}, scrollIntoView: (options) => scrolls.push({ mark: chapter, ...options }) }]);
    activeMarks += matches.length;
    return { matches, cleanup() { activeMarks -= matches.length; cleanups++; } };
  },
});
const { ChapterReader } = loadTs('src/app/stories/[storyId]/chapter-reader.tsx');
const children = {};
let reading;
function flush() {
  let passes = 0;
  do {
    assert.ok(++passes < 10, 'effect/state loop');
    dirty = false; cursor = 0; effects = [];
    const tree = ChapterReader({ initialQuery: 'harbor', children });
    tree.props.children.props.ref.current = {};
    reading = tree.props.value;
    effects.forEach((effect) => effect());
  } while (dirty);
}
function advance(ms) {
  const until = now + ms;
  for (;;) {
    const pending = [...timers].sort((a, b) => a[1].at - b[1].at)[0];
    if (!pending || pending[1].at > until) break;
    now = pending[1].at; timers.delete(pending[0]); pending[1].fn(); flush();
  }
  now = until;
}
function snapshot(label) { console.log('READER PASS', JSON.stringify({ label, query: reading.query, current: reading.current, total: reading.total, activeMarks, scans: [...scans], timers: timers.size })); }
flush();
assert.equal(reading.current, 2); assert.equal(reading.total, 2); assert.equal(timers.size, 0);
assert.deepEqual(scrolls.at(-1), { id: 'chapter-12', block: 'start' });
snapshot('immediate arrival selects anchored chapter and scrolls its top');
reading.setQuery('tide'); flush();
assert.equal(reading.total, 0); assert.equal(activeMarks, 0);
const beforeMove = scrolls.length; reading.move(1); assert.equal(scrolls.length, beforeMove);
advance(299); assert.equal(reading.total, 0); assert.equal(scans.length, 1);
snapshot('replacement query pending at 299ms; controls have zero total');
reading.setQuery('harbor'); flush();
assert.equal(reading.total, 0); assert.equal(activeMarks, 0);
snapshot('return to earlier query remains zero before rescan');
advance(300); assert.deepEqual(scans, ['harbor', 'harbor']); assert.equal(reading.current, 2);
reading.setQuery(' harbor '); flush(); assert.equal(activeMarks, 2); assert.equal(timers.size, 0);
snapshot('same normalized query preserves marks without another scan');
locate('http://localhost/stories/s?q=tide#chapter-1'); listeners.get('popstate')(); flush();
assert.equal(reading.total, 0); assert.equal(activeMarks, 0);
assert.deepEqual(scrolls.at(-1), { id: 'chapter-1', block: 'start' });
snapshot('popstate changed query immediately clears counter and restores chapter');
advance(300); assert.equal(reading.total, 3); assert.equal(reading.current, 1);
locate('http://localhost/stories/s?q=tide#chapter-12'); listeners.get('popstate')(); flush();
assert.equal(reading.current, 2); assert.equal(scans.length, 3);
snapshot('popstate anchor-only restores match without rescan');
reading.setQuery(''); flush(); assert.equal(reading.total, 0); assert.equal(activeMarks, 0); assert.equal(timers.size, 0);
snapshot('clear removes marks and does not scan');
reading.setQuery('harbor'); flush(); advance(100);
for (const slot of slots) slot?.cleanup?.();
assert.equal(timers.size, 0); assert.equal(listeners.size, 0);
advance(1000); assert.equal(scans.length, 3); assert.equal(activeMarks, 0); assert.equal(cleanups, 3);
snapshot('unmount cancels pending scan, removes listener, leaves no marks');
console.log('ALL REVIEWER PROBES PASSED');
