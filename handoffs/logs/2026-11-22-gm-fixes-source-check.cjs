// Read-only source sink check; no provider/database calls.
const assert = require('node:assert/strict');
const path = require('node:path');
require('../../apps/web/scripts/server-only-shim.cjs');
require('./import-polish-typescript-loader.cjs');
const root = path.resolve(__dirname, '../..');
const { readCampaignFolder } = require(path.join(root, 'apps/web/src/lib/import/campaign-folder.ts'));
const { buildCampaignValidationRules, buildCampaignCanonBible } = require(path.join(root, 'apps/web/src/lib/import/universe-builder.ts'));
const { buildMemberArchiveDocuments } = require(path.join(root, 'apps/web/src/lib/import/public-archive.ts'));
const folder = readCampaignFolder(path.join(root, 'NarutoLarp'));
const rules = buildCampaignValidationRules(folder.rulesFiles, folder.canonExceptions);
const members = rules.filter(rule => rule.visibility !== 'gm');
const canon = buildCampaignCanonBible({ ...folder.rulesFiles, 'canon-exceptions.md': folder.canonExceptions });
const archive = buildMemberArchiveDocuments(folder.sourceDocuments);
for (const [sink, value] of Object.entries({ memberRules: members, publicCanon: canon, memberArchive: archive })) {
  const matches = JSON.stringify(value).match(/Senju father|eye arc|SA-1/gi) || [];
  assert.equal(matches.length, 0, sink);
  console.log(`${sink}: ${matches.length} prohibited phrase matches`);
}
console.log(`rules: members ${members.length}, gm ${rules.length - members.length}; archive documents ${Object.keys(archive).length}`);
