const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
require('./import-polish-typescript-loader.cjs');
const head = require('./2026-11-22-import-polish-review2-head-sheet.ts');
const current = require(path.join(root, 'apps/web/src/lib/import/entity-sheet-parser.ts'));
const { stripPrivateSections } = require(path.join(root, 'apps/web/src/lib/import/private-content.ts'));
const strings = value => typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(strings) : [];
const dir = path.join(root, 'NarutoLarp/entities/characters');
let suffixCount = 0;
for (const name of fs.readdirSync(dir).filter(name => name.endsWith('.md') && name !== '_TEMPLATE.md').sort()) {
  const source = fs.readFileSync(path.join(dir, name), 'utf8').replace(/\r\n/g, '\n');
  const before = head.parseCharacterSheet(source);
  const after = current.parseCharacterSheet(source);
  assert.deepEqual(after.issues, before.issues);
  assert.deepEqual(after.sheet.relationships, before.sheet.relationships);
  const changedFields = Object.keys(before.sheet).filter(key => JSON.stringify(before.sheet[key]) !== JSON.stringify(after.sheet[key]));
  const punctuation = [];
  for (const field of changedFields) {
    assert.equal(name, 'gino.md');
    assert.ok(['description', 'currentStateNotes'].includes(field));
    const oldText = before.sheet[field];
    const newText = after.sheet[field];
    let start = 0;
    while (oldText[start] === newText[start] && start < Math.min(oldText.length, newText.length)) start++;
    let end = 0;
    while (end < oldText.length - start && end < newText.length - start && oldText.at(-1-end) === newText.at(-1-end)) end++;
    const oldSegment = oldText.slice(start, oldText.length - end);
    const newSegment = newText.slice(start, newText.length - end);
    assert.equal(oldSegment.replace(/\s/g, ''), '*(');
    assert.equal(newSegment.replace(/\s/g, ''), '');
    assert.equal(newText, oldText.replace(/^\s*\*\([\t ]*$/gm, '').replace(/\n{3,}/g, '\n\n').trim());
    punctuation.push({ field, removed: oldSegment, added: newSegment });
  }
  const fields = strings(after.sheet);
  assert.ok(fields.every(value => !/gm-private/i.test(value)));
  let checked = 0;
  for (const line of source.split('\n')) {
    const marker = /gm-private\b/i.exec(line);
    if (!marker || /^\s*#/.test(line)) continue;
    const tail = line.slice(marker.index + marker[0].length).replace(/^[:\s*()—-]+/, '').trim();
    if (tail.length < 20) continue;
    const fragment = tail.slice(0, 100);
    assert.ok(fields.every(value => !value.includes(fragment)), `${name}: private suffix survived`);
    checked++;
  }
  suffixCount += checked;
  console.log(JSON.stringify({ sheet: name, relationshipsEqualHead: true, publicStatePreserved: true, changedFields, punctuation, checkedPrivateSuffixes: checked, allParsedFieldsMarkerFree: true }));
}
const header = '# Test\n\n**Type:** Player Character\n**Village / Team:** X\n**Rank:** Genin\n**Age:** 12\n**Clan:** None\n\n';
const cases = {
  inline: '## Relationships\n- **Friend** — Visible. GM-private SECRET_INLINE\n  SECRET_CONTINUATION\n- **Public** — Still visible.',
  nested: '## Relationships\n- **Parent** — Visible.\n  - **GM-private:** SECRET_CHILD\n    SECRET_CONTINUATION\n    - SECRET_DESCENDANT\n  - **Sibling** — Still visible.',
  privateHeading: '## GM-private\nSECRET_SECTION\n### Child\nSECRET_SUBSECTION\n## Current State\n- **Location:** Visible.',
  paragraph: '## Current State\nPublic paragraph. GM-private SECRET_PARAGRAPH\nSECRET_CONTINUATION\n\nPublic afterward.',
};
for (const [shape, body] of Object.entries(cases)) {
  const parsed = current.parseCharacterSheet(header + body);
  assert.ok(!/gm-private|SECRET_/.test(JSON.stringify(parsed.sheet)));
  const strict = stripPrivateSections(body).markdown;
  assert.ok(!/gm-private|SECRET_/.test(strict));
  if (shape === 'inline') assert.ok(!strict.includes('**Friend**'));
  if (shape === 'nested') assert.ok(!strict.includes('**Parent**'));
  if (shape === 'paragraph') assert.ok(!strict.includes('Public paragraph.'));
  console.log(JSON.stringify({ fixture: shape, parsedFieldsPrivateTailFree: true, strictWholeBlockPolicy: true }));
}
console.log(JSON.stringify({ comparedSheets: 9, checkedPrivateSuffixes: suffixCount, result: 'PASS' }));
