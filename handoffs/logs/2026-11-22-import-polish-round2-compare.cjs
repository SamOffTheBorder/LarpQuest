const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../..');
require('./import-polish-typescript-loader.cjs');
const head = require('./2026-11-22-import-polish-round2-head-sheet.ts');
const current = require(path.join(root, 'apps/web/src/lib/import/entity-sheet-parser.ts'));
const directory = path.join(root, 'NarutoLarp/entities/characters');
for (const name of fs.readdirSync(directory).filter(name => name.endsWith('.md') && name !== '_TEMPLATE.md').sort()) {
  const source = fs.readFileSync(path.join(directory, name), 'utf8').replace(/\r\n/g, '\n');
  const oldSheet = head.parseCharacterSheet(source).sheet;
  const newSheet = current.parseCharacterSheet(source).sheet;
  assert.deepEqual(newSheet.relationships, oldSheet.relationships, `${name}: all relationship keys and values`);
  const changedFields = [];
  const differences = [];
  for (const key of Object.keys(oldSheet)) {
    if (JSON.stringify(oldSheet[key]) === JSON.stringify(newSheet[key])) continue;
    changedFields.push(key);
    assert.ok(['description', 'currentStateNotes'].includes(key), `${name}: unexpected changed field ${key}`);
    const withoutOrphanAnnotation = oldSheet[key].replace(/^[\t ]*\*\([\t ]*$/gmu, '').replace(/\n{3,}/gu, '\n\n').trim();
    assert.equal(newSheet[key], withoutOrphanAnnotation, `${name}/${key}: only orphan private-annotation punctuation removed`);
    differences.push({ field: key, change: 'orphan private-annotation opening punctuation removed; all public content identical' });
  }
  assert.ok(!/gm-private/i.test(JSON.stringify(newSheet)), `${name}: no private marker survives`);
  console.log(JSON.stringify({ sheet: name, relationshipKeysAndValuesMatchHead: true, changedFields, differences, remainingDifferences: changedFields.length ? 'orphan private-annotation opening punctuation only' : 'none', publicCurrentStateMatchesHead: true }));
}
