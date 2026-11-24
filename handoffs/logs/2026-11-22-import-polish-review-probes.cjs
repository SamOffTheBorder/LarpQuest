const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
require('./import-polish-sandbox-user-info.cjs');
require(path.join(root, 'apps/web/scripts/server-only-shim.cjs'));
require('./import-polish-typescript-loader.cjs');
const current = require(path.join(root, 'apps/web/src/lib/import/entity-sheet-parser.ts'));
const baseline = require('./2026-11-22-import-polish-review-baseline-sheet.ts');
const { readCampaignFolder } = require(path.join(root, 'apps/web/src/lib/import/campaign-folder.ts'));
const { buildCampaignCanonBible, buildCampaignValidationRules } = require(path.join(root, 'apps/web/src/lib/import/universe-builder.ts'));
const { buildDryRunReport, formatDryRunReport } = require(path.join(root, 'apps/web/src/lib/import/dry-run-report.ts'));
const { parseChapterTranscript } = require(path.join(root, 'apps/web/src/lib/import/chapter-parser.ts'));
const { stripPrivateSections } = require(path.join(root, 'apps/web/src/lib/import/private-content.ts'));
const contents = readCampaignFolder(path.join(root, 'NarutoLarp'));
for (const [name, markdown] of Object.entries(contents.characterSheets)) {
  const oldSheet = baseline.parseCharacterSheet(markdown).sheet;
  const newSheet = current.parseCharacterSheet(markdown).sheet;
  const changed = Object.keys(oldSheet).filter(key => JSON.stringify(oldSheet[key]) !== JSON.stringify(newSheet[key]));
  const removedRelationships = Object.keys(oldSheet.relationships).filter(key => !(key in newSheet.relationships));
  console.log(JSON.stringify({ sheet: name, changedFields: changed, removedRelationships, privateMarkerRemains: /gm-private/i.test(JSON.stringify(newSheet)) }));
}
const sources = { ...contents.rulesFiles, 'canon-exceptions.md': contents.canonExceptions };
const rules = buildCampaignValidationRules(contents.rulesFiles, contents.canonExceptions);
const canon = buildCampaignCanonBible(sources);
const report = formatDryRunReport(buildDryRunReport(contents.transcript, contents.characterSheets, contents.entitySources, contents.rulesFiles, contents.canonExceptions));
const sinks = { rules: JSON.stringify(rules), canon: JSON.stringify(canon), report };
for (const [name, output] of Object.entries(sinks)) console.log(JSON.stringify({ sink: name, forbiddenMatches: output.match(/GM-private|Scheduled arc|FULL LINEAGE MECHANISM/gi) ?? [] }));
const privateSnippets = ['base Sharingan awakens in the post-Crush timeskip', 'The mother, Yuriko, WAS Indra', 'the reunion chapter between SA-1 steps', 'the full arc — Mangekyō, the PC-on-PC fight'];
for (const fragment of privateSnippets) console.log(JSON.stringify({ privateFragment: fragment, survivingSinks: Object.keys(sinks).filter(name => sinks[name].includes(fragment)) }));
console.log('STATUS row names: ' + [...new Set(parseChapterTranscript(contents.transcript).chapters.flatMap(ch => ch.statusRows.map(row => row.character)))].join(', '));
for (const [shape, markdown] of Object.entries({ code: '## Public\n```\nGM-private secret\n```\n\nVisible.', table: '## Public\n| Name | Notes |\n|---|---|\n| GM-private | secret |\n\nVisible.', quote: '## Public\n> **GM-private:**\n>\n> secret\n\nVisible.' })) {
  const output = stripPrivateSections(markdown).markdown;
  console.log(JSON.stringify({ shape, secretSurvives: /gm-private|secret/i.test(output), publicSurvives: output.includes('Visible.') }));
}
