import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { CampaignImportConfig } from './campaign-import-config';
import { splitCampaignAudience } from './campaign-audience';
const config = { sources: { exclude: ['excluded/**'], private: ['threads/**', 'entities/npcs/original.md'], privateLabels: ['Next, if nobody interferes'], publicArchive: [], extraPublicRules: [], entitySources: [] } } as unknown as CampaignImportConfig;

/** True when `input` is `pub` with each private piece inserted verbatim, in order, so every line matches exactly. */
function interleaves(input: string, pub: string, pieces: string[]): boolean {
 const walk = (p: number, a: number, k: number): boolean => {
  if (k === pieces.length) return input.slice(p) === pub.slice(a);
  const piece = pieces[k]!;
  for (let t = p; t <= input.length; t++) {
   if (t > p && input[t - 1] !== pub[a + t - 1 - p]) return false;
   if (input.startsWith(piece, t) && walk(t + piece.length, a + t - p, k + 1)) return true;
  }
  return false;
 };
 return walk(0, 0, 0);
}
const cases = [
 ['whole file','threads/a.md','GM-PRIVATE. amber\nneighbour\n','amber',false],
 ['heading two','a.md','# Public\n## GM-private\ncobalt\n## Next\nneighbour\n','cobalt',true],
 ['heading four','a.md','# Public\n#### GM-private: topic\nindigo\n#### Next\nneighbour\n','indigo',true],
 ['paragraph','a.md','# Public\nGM-private: vermilion\ncontinuation\n\nneighbour\n','vermilion',true],
 ['list','a.md','# Public\n- **GM-private:** chartreuse\n  continuation\n  - nested\n- neighbour\n','chartreuse',true],
 ['table row','a.md','| Name | Note |\n| --- | --- |\n| GM-private: sienna | x |\n| neighbour | y |\n','sienna',true],
 ['table header','a.md','| GM-private: ochre | Name |\n| --- | --- |\n| hidden | x |\n\nneighbour\n','ochre',true],
 ['added label','a.md','- **Next, if nobody interferes:** violet\n- neighbour\n','violet',true],
 ['blockquote','a.md','> **GM-private:** magenta\n> continuation\n\nneighbour\n','magenta',true],
] as const;
describe('campaign audience partition', () => {
 it.each(cases)('%s', (_name,path,input,secret,visible) => {
  const result = splitCampaignAudience({[path]: input}, config), priv = result.privateDocuments.map(d => d.markdown).join('');
  expect(Object.values(result.publicSources).join('')).not.toContain(secret);
  expect(priv.split(secret)).toHaveLength(2);
  expect(visible ? result.publicSources[path] : priv).toContain('neighbour');
 });
 it('keeps code and prose mentions public', () => {
  const input = '# Public\n```md\n## GM-private literal\n```\n`GM-private inline`\nA sentence mentions GM-private and Next, if nobody interferes.\n';
  expect(splitCampaignAudience({'a.md': input}, config).publicSources['a.md']).toBe(input);
 });
 it('excludes before privacy', () => {
  const result = splitCampaignAudience({'excluded/a.md': 'secret', 'a.md': 'neighbour'}, {...config, sources: {...config.sources, private: ['excluded/**']}});
  expect(result.publicSources).toEqual({'a.md': 'neighbour'}); expect(result.privateDocuments).toEqual([]);
 });
 it('partitions real files without losing lines', () => {
  const paths = ['entities/factions.md','entities/npcs/canon.md','entities/npcs/original.md','rules/nen.md','rules/progression.md','threads/clocks.md'];
  const inputs = Object.fromEntries(paths.map(path => [path, readFileSync(resolve(process.cwd(), '../../HunterXHunterLarp', path), 'utf8')]));
  const result = splitCampaignAudience(inputs, config);
  for (const path of paths) {
   expect(interleaves(inputs[path]!, result.publicSources[path] ?? '', result.privateDocuments.filter(d => d.sourcePath === path).map(d => d.markdown)), path).toBe(true);
  }
  const factions = result.publicSources['entities/factions.md']!;
  for (const line of inputs['entities/factions.md']!.split('\n').filter(line => /^- \*\*(?:GM-private|Next, if nobody interferes):/iu.test(line))) expect(factions).not.toContain(line);
  expect(factions).toContain(inputs['entities/factions.md']!.split('\n')[2]);
  expect(factions).toContain(inputs['entities/factions.md']!.split('\n')[10]);
  expect(factions).toContain(inputs['entities/factions.md']!.split('\n')[188]);
  expect(result.publicSources['entities/npcs/canon.md']).toContain(inputs['entities/npcs/canon.md']!.split('\n')[2]);
  expect(result.publicSources['entities/npcs/canon.md']).toContain(inputs['entities/npcs/canon.md']!.split('\n')[19]);
  expect(result.publicSources['rules/progression.md']).toContain('Moves from GM-private to known');
  expect(result.publicSources['rules/progression.md']).toContain('A vow taken');
  for (const path of ['threads/clocks.md','entities/npcs/original.md']) { expect(result.publicSources[path]).toBeUndefined(); expect(result.privateDocuments.find(d => d.sourcePath === path)?.markdown).toBe(inputs[path]); }
 });
});


describe('round 2 decisions', () => {
 const checks = [
  ['colon marker and mention', '# Heading\nGM-private is a mention.\n\n**GM-private:** scarlet\n\nneighbour\n', 'scarlet'],
  ['inline tail', '# Heading\nSafe prefix. GM-private: copper\ncontinued\n\nneighbour\n', 'copper'],
  ['fenced marker', '# Heading\n```md\n## GM-private: silver\n```\nneighbour\n', 'silver'],
  ['inline code marker', '# Heading\nSafe `GM-private: gold` remainder\n\nneighbour\n', 'gold'],
  ['nested quote', '# Heading\n> public\n> > GM-private: bronze\n> > secret continuation\n> neighbour\n', 'bronze'],
  ['table without leading pipes', '# Heading\nName | Note\n--- | ---\nGM-private: pearl | x\nneighbour | y\n', 'pearl'],
  ['whole heading piece', '# Heading\n## GM-private\njade\nsecond\n## Next\nneighbour\n', 'jade'],
 ] as const;
 it.each(checks)('%s', (_name, input, secret) => {
  const result = splitCampaignAudience({'a.md': input}, config);
  const pub = Object.values(result.publicSources).join(''), priv = result.privateDocuments.map(d => d.markdown).join('');
  expect(pub).not.toContain(secret); expect(priv.split(secret)).toHaveLength(2); expect(pub).toContain('neighbour');
  if (secret === 'jade') expect(result.privateDocuments).toHaveLength(1);
  if (secret === 'bronze') expect(pub).toContain('> public');
  if (secret === 'copper' || secret === 'gold') expect(pub).toContain('Safe');
 });
 it('makes a leading banner private without a selector', () => {
  const result = splitCampaignAudience({'banner.md':'\nGM-private: topaz\nrest\n', 'public.md':'neighbour\n'}, config);
  expect(Object.values(result.publicSources).join('')).not.toContain('topaz');
  expect(result.privateDocuments.map(d => d.markdown).join('').split('topaz')).toHaveLength(2);
  expect(result.publicSources['public.md']).toContain('neighbour');
 });
 it('excludes all copies', () => {
  const result = splitCampaignAudience({'excluded/a.md':'onyx', 'a.md':'neighbour'}, config);
  expect(JSON.stringify(result)).not.toContain('onyx'); expect(result.publicSources['a.md']).toContain('neighbour');
 });
});


it('accounts for every selected real Markdown file and leaves no colon marker public', () => {
 const root = resolve(process.cwd(), '../../HunterXHunterLarp');
 const walk = (dir: string, prefix = ''): string[] => readdirSync(dir, {withFileTypes:true}).flatMap(entry => {
  const path = prefix ? `${prefix}/${entry.name}` : entry.name;
  if (['obsidian','tools'].includes(path) || path === 'visuals/_smoke-test') return [];
  return entry.isDirectory() ? walk(resolve(dir, entry.name), path) : entry.isFile() && path.endsWith('.md') ? [path] : [];
 });
 const paths = walk(root).sort();
 const inputs = Object.fromEntries(paths.map(path => [path, readFileSync(resolve(root,path),'utf8')]));
 const campaign = {...config, sources: {...config.sources, exclude:['obsidian/**','tools/**','visuals/_smoke-test/**'], private:['GM.md','threads/**','entities/npcs/original.md','obsidian/_retired/**']}};
 const result = splitCampaignAudience(inputs, campaign);
 for (const path of paths) {
  const docs = result.privateDocuments.filter(d => d.sourcePath === path), priv = docs.map(d => d.markdown).join(''), pub = result.publicSources[path] ?? '';
  expect(interleaves(inputs[path]!, pub, docs.map(d => d.markdown)), path).toBe(true);
  expect(pub, path).not.toMatch(/(?:GM-private|Next, if nobody interferes)(?::\*\*|\*\*:|:)/iu);
  console.log(`COUNTS ${path} ${docs.length} ${(priv.match(/\n/gu) ?? []).length}`);
 }
});

it('handles inline list tails, headings inside safe fences, and a private header without leading pipes', () => {
 const input = '# Public\n```md\n## GM-private example\n```\n- safe prefix **GM-private:** quartz\n  continuation\n- neighbour\n\nGM-private: opal | Column\n--- | ---\ndata | value\n\nend\n';
 const result = splitCampaignAudience({'a.md':input},config), pub = result.publicSources['a.md']!, priv = result.privateDocuments.map(d => d.markdown).join('');
 expect(pub).toContain('## GM-private example'); expect(pub).toContain('safe prefix'); expect(pub).toContain('neighbour'); expect(pub).toContain('end');
 for (const secret of ['quartz','opal','continuation','data | value']) { expect(pub).not.toContain(secret); expect(priv.split(secret)).toHaveLength(2); }
 expect(result.privateDocuments[0]?.section).toBe('Public'); expect(result.privateDocuments.map(d => d.ordinal)).toEqual([0,1]);
});


describe('audit fixes: latent Markdown forms', () => {
 const run = (input: string, path = 'a.md') => {
  const result = splitCampaignAudience({[path]: input}, config);
  return { pub: result.publicSources[path] ?? '', priv: result.privateDocuments.map(d => d.markdown).join(''), docs: result.privateDocuments };
 };
 const leaks = [
  ['setext heading, equals', 'GM-private\n==========\n\ncanary\n'],
  ['setext heading, dashes', 'Public\n\nGM-private\n----------\n\ncanary\n'],
  ['setext heading with a colon', 'Public\n\nGM-private: topic\n----------\n\ncanary\n'],
  ['underscore emphasis', 'Intro.\n\n_GM-private:_ canary\n'],
  ['double underscore emphasis', 'Intro.\n\n__GM-private:__ canary\n'],
  ['single star emphasis', 'Intro.\n\n*GM-private*: canary\n'],
  ['underscore emphasis outside the colon', 'Intro.\n\n_GM-private_: canary\n'],
  ['heading in underscore emphasis', '# Top\n\n## _GM-private_\n\ncanary\n'],
  ['heading in double underscore emphasis', '# Top\n\n## __GM-private__\n\ncanary\n'],
  ['heading in single star emphasis', '# Top\n\n## *GM-private*\n\ncanary\n'],
  ['space before the colon', 'Intro.\n\nGM-private : canary\n'],
  ['bold label then spaced colon', 'Intro.\n\n**GM-private** : canary\n'],
  ['byte order mark before a private heading', '﻿## GM-private\n\ncanary\n'],
  ['lazy blockquote continuation', '> GM-private: x\ncanary\n'],
  ['lazy continuation over several lines', '> GM-private: x\nmore\ncanary\n'],
  ['footnote continuation paragraph', 'Text[^1].\n\n[^1]: GM-private: x\n\n    canary\n'],
  ['list item in underscore emphasis', '- _GM-private:_ canary\n- neighbour\n'],
  ['rule directly after private ATX body', '#### GM-private\ncanary\n---\n'],
  ['equals rule directly after private h3 body', '### GM-private\ncanary\n===\n'],
  ['rule directly after private setext body', 'GM-private\n----------\ncanary\n---\n'],
  ['triple emphasis label', 'Intro.\n\n***GM-private***: canary\n'],
  ['mixed emphasis label', 'Intro.\n\n**_GM-private_**: canary\n'],
  ['mixed emphasis label, underscore outside', 'Intro.\n\n_**GM-private**_: canary\n'],
  ['heading with triple emphasis', '# Top\n\n## ***GM-private***\n\ncanary\n'],
  ['heading with mixed emphasis', '# Top\n\n## **_GM-private_**\n\ncanary\n'],
  ['heading with possessive', "# Top\n\n## GM-private's notes\n\ncanary\n"],
  ['heading with full stop', '# Top\n\n## GM-private.\n\ncanary\n'],
  ['heading with comma', '# Top\n\n## GM-private, notes\n\ncanary\n'],
  ['heading with hyphen', '# Top\n\n## GM-private-notes\n\ncanary\n'],
  ['setext heading with possessive', "GM-private's notes\n----------\n\ncanary\n"],
  ['footnote continuation after two blank lines', 'Text[^1].\n\n[^1]: GM-private: x\n\n\n    canary\n'],
  ['footnote continuation after four blank lines', 'Text[^1].\n\n[^1]: GM-private: x\n\n\n\n\n    canary\n'],
 ] as const;
 it.each(leaks)('keeps %s off the public side', (_name, input) => {
  const { pub, priv } = run(input);
  expect(pub).not.toContain('canary');
  expect(priv.split('canary')).toHaveLength(2);
  expect(interleaves(input, pub, run(input).docs.map(d => d.markdown))).toBe(true);
 });
 it('fails closed: a setext heading after a private section stays private (changed from keep, round 3)', () => {
  const { pub, priv } = run('GM-private\n----------\n\ncanary\n\nNext\n----------\n\nneighbour\n');
  expect(priv).toContain('canary'); expect(pub).not.toContain('canary'); expect(priv).toContain('Next\n----------\n\nneighbour');
  const atx = run('Top\n\n## GM-private\ncanary\n\nNext\n==========\n\nneighbour\n');
  expect(atx.pub).not.toContain('canary'); expect(atx.priv).toContain('neighbour');
  const ended = run('## GM-private\ncanary\n\n## Next\n\nneighbour\n');
  expect(ended.pub).toContain('## Next\n\nneighbour');
 });
 it.each([
  ['dashes', '#### GM-private\n\ncanary\n---\n'],
  ['equals', '#### GM-private\n\ncanary\n===\n'],
  ['second paragraph on top of underline', '#### GM-private\n\nfirst\n\ncanary\n---\n'],
  ['whitespace-only blank line', '#### GM-private\n  \t\ncanary\n---\n'],
 ])('keeps private ATX body above a setext underline private: %s', (_n, input) => {
  const { pub, priv } = run(input);
  expect(pub).not.toContain('canary'); expect(priv).toContain('canary');
 });
 it('keeps a lazy continuation public when the quote is not private, and stops at a heading or blank line', () => {
  expect(run('> public\nlazy\n').pub).toBe('> public\nlazy\n');
  const stop = run('> GM-private: x\n\nneighbour\n');
  expect(stop.pub).toContain('neighbour'); expect(stop.priv).toBe('> GM-private: x\n');
  const heading = run('> GM-private: x\n## Next\nneighbour\n');
  expect(heading.pub).toBe('## Next\nneighbour\n');
 });
 it('keeps the byte order mark in the output bytes', () => {
  const input = '﻿## GM-private\n\ncanary\n';
  expect(run(input).priv).toBe(input);
  const banner = run('﻿GM-private: whole\nrest\n');
  expect(banner.pub).toBe(''); expect(banner.priv).toBe('﻿GM-private: whole\nrest\n');
  const pubFirst = run('﻿# Title\n\nGM-private: x\n');
  expect(pubFirst.pub.startsWith('﻿# Title')).toBe(true);
 });
 it('keeps ordinary words that merely contain the label public', () => {
  const input = '# Top\n\n## GM-privateer log\n\nneighbour\n\nA GM-privately held view.\n';
  expect(run(input).pub).toBe(input);
 });
 it('keeps a footnote without a marker public', () => {
  const input = 'Text[^1].\n\n[^1]: public note\n\n    still public\n';
  expect(run(input).pub).toBe(input);
 });
 it('pins CRLF and trailing-hash behaviour', () => {
  const crlf = run('# Top\r\n\r\n## GM-private\r\n\r\ncanary\r\n\r\n## Next\r\nneighbour\r\n');
  expect(crlf.pub).not.toContain('canary'); expect(crlf.pub).toContain('neighbour\r\n'); expect(crlf.priv).toBe('## GM-private\r\n\r\ncanary\r\n\r\n');
  const para = run('Intro.\r\nGM-private: canary\r\nmore\r\n\r\nneighbour\r\n');
  expect(para.pub).toBe('Intro.\r\n\r\nneighbour\r\n'); expect(para.priv).toBe('GM-private: canary\r\nmore\r\n');
  const hash = run('# Top\n\n## GM-private ##\n\ncanary\n\n## Next ##\nneighbour\n');
  expect(hash.pub).not.toContain('canary'); expect(hash.pub).toContain('## Next ##\nneighbour');
 });
 it('still treats a bare mention, a mention with no colon, and a longer word as public', () => {
  const input = 'Moves from GM-private to known.\n\nThe GM-privateer sails.\n\n_GM-private_ is a word here.\n';
  expect(run(input).pub).toBe(input);
 });
});
