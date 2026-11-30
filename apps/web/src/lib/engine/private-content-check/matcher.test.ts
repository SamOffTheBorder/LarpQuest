import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as C from './constants';
import { matchPrivateContent, type GmOnlyMatcherResult, type MatcherInput } from './index';
import { stemEnglish } from './lang/en';
import { getLang } from './lang';

// Made-up fictional setting: a salt-trading harbor town. No campaign text.
const PRIVATE_A =
  'Secretly, Orsolya Venn leads the Lantern Salt Syndicate. She buries the tally ledger beneath the old kiln at Quillmarsh. ' +
  'The Brinewick archive holds the second key.';
const PRIVATE_B = 'Soon Ferrin Dask owes a debt to the Lantern Salt Syndicate and hides it from Quillmarsh.';
const PUBLIC = [
  'Port Hallow is a harbor town where salt barges dock each morning. Merchants trade rope, tar and lamp oil along the quay. ' +
    'The harbor council meets every week to settle disputes about moorings and tariffs.',
];
// Large enough public corpus (>= 200 content tokens) so anchor weights are not halved.
const BIG_PUBLIC = [...PUBLIC, Array.from({ length: 260 }, (_, i) => 'plainword' + String.fromCharCode(97 + (i % 26)) + String.fromCharCode(97 + Math.floor(i / 26))).join(' ')];
const ENTITIES = ['Mara Tolliver', 'Port Hallow', 'Quillmarsh'];

/** A negative test must prove the check ran to the end: fails on 'check-failed', 'incomplete' and 'flagged'. */
function expectClean(r: GmOnlyMatcherResult, label?: string): void {
  expect({ status: r.status, reasons: r.truncationReasons, findings: r.findings.length }, label).toEqual({
    status: 'clean',
    reasons: [],
    findings: 0,
  });
  expect(r.incomplete).toBe(false);
}

function input(prose: string, over: Partial<MatcherInput> = {}): MatcherInput {
  return {
    prose,
    gmOnlySources: [
      { id: 'a', text: PRIVATE_A },
      { id: 'b', text: PRIVATE_B },
    ],
    publicTexts: PUBLIC,
    publicEntityNames: ENTITIES,
    ...over,
  };
}

describe('matcher tiers', () => {
  it('flags a verbatim span (24+ chars)', () => {
    const prose = 'Mara walked on. She buries the tally ledger beneath the old kiln, the clerk whispered.';
    const r = matchPrivateContent(input(prose));
    expect(r.status).toBe('flagged');
    const f = r.findings.find((x) => x.tier === 'verbatim')!;
    expect(f.sourceIds).toEqual(['a']);
    expect(prose.slice(f.start, f.end)).toBe(f.passage);
    expect(f.passage.toLowerCase()).toContain('tally ledger beneath');
    expect(f.matchedTerms.length).toBeLessThanOrEqual(12);
  });

  it('does not flag a short shared span under 24 chars', () => {
    const r = matchPrivateContent(input('The second key was never found by anyone.'));
    expect(r.findings.filter((f) => f.tier === 'verbatim')).toHaveLength(0);
    expect(r.status).not.toBe('check-failed');
    expect(r.incomplete).toBe(false);
  });

  it('flags a reordered and inflected phrase', () => {
    const prose = 'Everyone saw the ledger tally beneath it.';
    const r = matchPrivateContent(input(prose));
    expect(r.status).toBe('flagged');
    expect(r.findings[0]!.tier).toBe('phrase');
    expect(r.findings[0]!.sourceIds).toEqual(['a']);
  });

  it('does not flag a phrase that also appears in public text', () => {
    const r = matchPrivateContent(
      input('The harbor council meets every week, said Mara.', {
        gmOnlySources: [{ id: 'a', text: 'Secretly the harbor council meets every week in a cellar.' }],
      }),
    );
    expectClean(r);
  });

  it('does not flag a verbatim span that also appears in public text', () => {
    const r = matchPrivateContent(
      input('Merchants trade rope, tar and lamp oil along the quay.', {
        gmOnlySources: [{ id: 'a', text: 'Merchants trade rope, tar and lamp oil along the quay.' }],
      }),
    );
    expectClean(r);
  });

  it('flags two anchors in one window but not a one-off anchor', () => {
    const two = matchPrivateContent(input('Orsolya stared at Brinewick in the rain.', { publicTexts: BIG_PUBLIC }));
    expect(two.findings).toHaveLength(1);
    expect(two.findings[0]!.tier).toBe('anchor');
    const one = matchPrivateContent(input('Orsolya stared at the rain.', { publicTexts: BIG_PUBLIC }));
    expectClean(one);
  });

  it('a name used by two sources flags alone', () => {
    const r = matchPrivateContent(input('Nobody mentioned the Syndicate again.', { publicTexts: BIG_PUBLIC }));
    expect(r.findings.some((f) => f.tier === 'anchor')).toBe(true);
  });

  it('halves anchor weight when the public corpus is tiny', () => {
    const r = matchPrivateContent(input('Orsolya stared at Brinewick in the rain.'));
    expectClean(r);
  });

  it('never uses an entity name as an anchor', () => {
    // Quillmarsh is in both private texts but is also an entity name.
    const r = matchPrivateContent(input('Quillmarsh and Quillmarsh again, near Quillmarsh.', { publicTexts: BIG_PUBLIC }));
    expectClean(r);
  });

  it('never flags a GM note in the prose and keeps offsets', () => {
    const note = "**GM note on this chapter's shape:** Orsolya Venn secretly leads the Lantern Salt Syndicate.";
    const tail = 'She buries the tally ledger beneath the old kiln.';
    const prose = `${note}\n\nMara waited.\n\n${tail}`;
    const noteOnly = matchPrivateContent(input(`${note}\n\nMara waited.`));
    expectClean(noteOnly);
    const r = matchPrivateContent(input(prose));
    const f = r.findings[0]!;
    expect(prose.slice(f.start, f.end)).toBe(f.passage);
    expect(f.start).toBeGreaterThan(note.length);
  });

  it('documents paraphrase as a miss', () => {
    const r = matchPrivateContent(
      input('The official in charge of the lights was, in truth, the hidden head of the salt smugglers.'),
    );
    expectClean(r);
  });
});

describe('text handling', () => {
  it('handles curly quotes, case and hyphenation', () => {
    const prose = 'ORSOLYA VENN SECRETLY LEADS the lantern salt syn-\ndicate, they said.';
    const r = matchPrivateContent(input(prose));
    expect(r.status).toBe('flagged');
    const f = r.findings[0]!;
    expect(prose.slice(f.start, f.end)).toBe(f.passage);
    const curly = matchPrivateContent(
      input('Soon Ferrin Dask owes a debt to the Lantern Salt Syndicate’s men.', {
        gmOnlySources: [{ id: 'b', text: "Ferrin Dask owes a debt to the Lantern Salt Syndicate's men." }],
      }),
    );
    expect(curly.status).toBe('flagged');
  });

  it('keeps offsets valid with Unicode and non-BMP characters before the match', () => {
    const prose = 'Café 🔥 “quoted” — she buries the tally ledger beneath the old kiln.';
    const r = matchPrivateContent(input(prose));
    const f = r.findings[0]!;
    expect(prose.slice(f.start, f.end)).toBe(f.passage);
    expect(f.passage.toLowerCase().startsWith('she buries')).toBe(true);
  });

  it('stems generic English inflections', () => {
    const s = (w: string) => stemEnglish(w);
    expect(s('ledgers')).toBe(s('ledger'));
    expect(s('stopped')).toBe(s('stop'));
    expect(s('burying')).toBe('bury');
    expect(s('names')).toBe(s('named'));
    expect(s("harbor's")).toBe(s('harbor'));
    expect(s('boxes')).toBe('box');
    expect(getLang('xx')).toBe(getLang('en'));
  });
});

describe('caps, determinism, fingerprints', () => {
  it('truncates instead of throwing when a cap is hit', () => {
    const big = 'filler words here. '.repeat(Math.ceil(C.MAX_PROSE_CHARS / 19) + 10);
    const r = matchPrivateContent(input(big));
    expect(r.truncated).toBe(true);
    expect(r.truncationReasons).toContain('prose');
    const many = Array.from({ length: C.MAX_SOURCES + 5 }, (_, i) => ({ id: 's' + i, text: 'Zed' + i }));
    const r2 = matchPrivateContent(input('hi', { gmOnlySources: many }));
    expect(r2.truncationReasons).toContain('sources');
  });

  it('caps the number of findings', () => {
    const sentences = Array.from(
      { length: C.MAX_FINDINGS + 20 },
      (_, i) => `She buries the tally ledger beneath the old kiln number ${i}.`,
    );
    const prose = sentences.join('\n\nThe rain fell on Mara.\n\nThe rain fell on Mara again.\n\nThe tide came.\n\n');
    const r = matchPrivateContent(input(prose));
    expect(r.findings.length).toBeLessThanOrEqual(C.MAX_FINDINGS);
  });

  it('is deterministic', () => {
    const prose = 'Orsolya stared at Brinewick. She buries the tally ledger beneath the old kiln.';
    expect(JSON.stringify(matchPrivateContent(input(prose)))).toBe(JSON.stringify(matchPrivateContent(input(prose))));
  });

  it('keeps the fingerprint when unrelated prose changes', () => {
    const hit = 'She buries the tally ledger beneath the old kiln.';
    const a = matchPrivateContent(input(`Rain fell. ${hit}`));
    const b = matchPrivateContent(input(`A much longer unrelated opening about boats and gulls. Rain fell hard. ${hit}`));
    expect(a.findings[0]!.fingerprint).toBe(b.findings[0]!.fingerprint);
    expect(a.findings[0]!.start).not.toBe(b.findings[0]!.start);
  });

  it('returns clean for empty input', () => {
    expect(matchPrivateContent(input('', { gmOnlySources: [] })).status).toBe('clean');
  });
});

describe('review fixes', () => {
  it('matches possessive anchors, straight and curly (F4)', () => {
    for (const apos of ["'", '’']) {
      const r = matchPrivateContent(input(`Orsolya${apos}s boat reached Brinewick${apos}s pier.`, { publicTexts: BIG_PUBLIC }));
      expect(r.findings.some((f) => f.tier === 'anchor')).toBe(true);
    }
  });

  it('one anchor in many sources is one finding listing all ids (F3)', () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ id: 's' + String(i).padStart(2, '0'), text: 'Then Vexmoor rose at dawn.' }));
    const r = matchPrivateContent(input('Nobody spoke of Vexmoor again.', { gmOnlySources: many, publicTexts: BIG_PUBLIC }));
    expect(r.findings).toHaveLength(1);
    expect(r.findings[0]!.sourceIds).toHaveLength(30);
  });

  it('entity names never become anchors even at a full public cap (F2)', () => {
    const filler = 'x '.repeat(C.MAX_PUBLIC_CHARS_TOTAL / 2 + 10);
    const r = matchPrivateContent(
      input('Quillmarsh and Quillmarsh again, near Quillmarsh.', { publicTexts: [filler], publicEntityNames: ['Quillmarsh'] }),
    );
    expect(r.findings).toHaveLength(0);
    expect(r.truncationReasons).toContain('public');
    // The cap fired, so this is NOT a clean pass.
    expect(r.status).toBe('incomplete');
    expect(r.incomplete).toBe(true);
  });

  it('keeps reviewer false-positive cases clean (F5)', () => {
    const src = [{ id: 'a', text: 'The coin lies well beneath the floor. I am not sure. Something was sewn inside the cloak.' }];
    for (const prose of ['She waited well beneath the bridge.', "I'm not sure, he said.", 'The note was sewn inside the lining.']) {
      expectClean(matchPrivateContent(input(prose, { gmOnlySources: src })), prose);
    }
  });

  it('does not flag a quoted public sentence plus one shared word (F6)', () => {
    const pub = 'Merchants trade rope, tar and lamp oil along the quay.';
    const r = matchPrivateContent(
      input(`${pub} Cinnabar.`, {
        gmOnlySources: [{ id: 'a', text: `${pub} Cinnabar.` }],
        publicTexts: [pub],
      }),
    );
    expect(r.findings.filter((f) => f.tier === 'verbatim')).toHaveLength(0);
    expect(r.status).not.toBe('check-failed');
  });

  it('flags a secret even when its first bigram repeats many times earlier (F7)', () => {
    const secret = 'the tally ledger beneath the old kiln';
    const prose = 'the tally ' .repeat(20) + 'ended. She hid ' + secret + ' there.';
    const r = matchPrivateContent(input(prose, { gmOnlySources: [{ id: 'a', text: `She hid ${secret} there.` }] }));
    expect(r.findings.some((f) => f.tier === 'verbatim' && f.passage.includes('beneath the old kiln'))).toBe(true);
  });

  it('fingerprints differ when terms past the twelfth differ (F8)', () => {
    const head = 'alpha bravo charlie delta echo foxtrot golf hotel india juliet kilo lima ';
    const mk = (tail: string) =>
      matchPrivateContent({
        prose: `${head}${tail}`,
        gmOnlySources: [{ id: 'a', text: `${head}${tail}` }],
        publicTexts: [],
        publicEntityNames: [],
      }).findings[0]!.fingerprint;
    expect(mk('mike november')).not.toBe(mk('oscar papa'));
  });

  it('treats digits as tokens (F9)', () => {
    const src = [{ id: 'a', text: 'The vault code is 4417 and opens at 0630.' }];
    const hit = matchPrivateContent(input('The vault code is 4417 and opens at 0630.', { gmOnlySources: src }));
    expect(hit.status).toBe('flagged');
    const miss = matchPrivateContent(input('The vault code is 9921 and opens at 1145.', { gmOnlySources: src }));
    expect(miss.findings.filter((f) => f.tier === 'verbatim')).toHaveLength(0);
    expect(miss.status).not.toBe('check-failed');
  });
});

describe('round 3: incomplete status, fair budgets, digits, common words', () => {
  const FILL = BIG_PUBLIC[1]!;
  const dig = (prose: string, priv: string) =>
    matchPrivateContent({
      prose,
      gmOnlySources: [{ id: 's1', text: priv }],
      publicTexts: ['Tessaly is a river town. Boatmen carry grain down the water each spring.', FILL],
      publicEntityNames: [],
    });

  it('a run cut short is never clean (a)', () => {
    const many = Array.from({ length: C.MAX_SOURCES + 5 }, (_, i) => ({ id: 's' + i, text: 'Zed' + i }));
    const cut = matchPrivateContent(input('hi', { gmOnlySources: many }));
    expect(cut.status).toBe('incomplete');
    expect(cut.incomplete).toBe(true);
    expect(cut.truncated).toBe(true);
    const cutWithHit = matchPrivateContent(
      input('She buries the tally ledger beneath the old kiln.', { gmOnlySources: [{ id: 'a', text: PRIVATE_A }, ...many] }),
    );
    expect(cutWithHit.status).toBe('flagged');
    expect(cutWithHit.incomplete).toBe(true);
    expectClean(matchPrivateContent(input('Nothing here.')));
  });

  it('finds the secret last behind a public song repeated in 12 notes (b)', () => {
    const chant = 'Up the hill and down the hill, ';
    const filler = 'The market opened late and the rain kept the stalls half empty all morning. ';
    const pub = [
      'The harbor song is public: ' + chant.repeat(300) + ' The captain sailed. A traitor was hanged. The captain is brave. ' + filler.repeat(200),
    ];
    const prose = filler.repeat(50) + chant.repeat(2000) + filler.repeat(20) + ' Everyone whispered that the captain is the traitor and always was. ';
    const sheets = Array.from({ length: 12 }, (_, k) => ({ id: 'l' + String(k).padStart(2, '0'), text: 'Lyrics: ' + chant.repeat(2000) }));
    const secret = { id: 'zz-secret', text: 'Plot note. In truth the captain is the traitor and always was.' };
    const r = matchPrivateContent({ prose, gmOnlySources: [...sheets, secret], publicTexts: pub, publicEntityNames: [] });
    expect(r.status).not.toBe('check-failed');
    expect(r.findings.some((f) => f.passage.includes('captain is the traitor') && f.sourceIds.includes('zz-secret'))).toBe(true);
  }, 60_000);

  it('does not count digits toward a match minimum: D4 and D6 stay clean (d)', () => {
    expectClean(dig('Chapter 12. Part 3. Day 4 of 30.', 'Chapter 12 notes. Part 3 of the plan. Day 4 of 30 the ambush.'), 'D4');
    expectClean(
      dig('Numbers 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 were called.', 'Table 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 lists loot.'),
      'D6',
    );
    expectClean(dig("At 10 o'clock on day 3 they met at the 2 bridges.", "Session 3: at 10 o'clock on day 3 the spy meets the duke."), 'D3');
  });

  it('keeps a secret number that sits inside a matching phrase (d)', () => {
    const priv = 'The vault code is 4417 and the guard captain keeps the brass key.';
    const hit = dig('Everyone knew the vault code is 4417 and the guard captain keeps the brass key.', priv);
    expect(hit.status).toBe('flagged');
    expect(hit.findings.some((f) => f.passage.includes('4417'))).toBe(true);
  });

  describe('common-word filter on verbatim matches (c)', () => {
    const generic = 'the people said it was the end of the day. a lot of people went home. it was a long day for the people. ';
    const publicCorpus = [generic.repeat(40) + 'The captain sailed. A traitor was hanged. Nobody trusted the captain, and the traitor ran. '];
    const run = (priv: string, prose: string) =>
      matchPrivateContent({ prose, gmOnlySources: [{ id: 'g', text: priv }], publicTexts: publicCorpus, publicEntityNames: [] });

    it('drops a long match made only of very common public words', () => {
      const r = run('Plan: the long day people home lot said end, then dawn.', 'Rumour has it the long day people home lot said end, said the clerk.');
      expect(r.status).not.toBe('check-failed');
      expect(r.failure).toBeUndefined();
      expect(r.findings.filter((f) => f.tier === 'verbatim')).toHaveLength(0);
    });

    it('keeps a secret phrased in ordinary words that are not top-frequency', () => {
      const r = run('Plot note. In truth the captain is the traitor and always was.', 'Everyone whispered that the captain is the traitor and always was.');
      expect(r.status).toBe('flagged');
      expect(r.findings.some((f) => f.tier === 'verbatim' && f.passage.includes('captain is the traitor'))).toBe(true);
    });
  });
});

function numericLiterals(src: string): string[] {
  const noComments = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  const noStrings = noComments.replace(/'[^'\n]*'|"[^"\n]*"|`[^`]*`/g, '""');
  return (noStrings.match(/(?<![\w.$])\d[\d_]*(?:\.\d+)?/g) ?? []).filter((n) => n !== '0' && n !== '1');
}

describe('constants discipline', () => {
  it('declares thresholds only in constants.ts and uses no inline numeric thresholds', () => {
    const dir = __dirname;
    const files = readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter(
      (f) => f.endsWith('.ts') && !f.endsWith('.test.ts') && f !== 'constants.ts',
    );
    for (const f of files) {
      const src = readFileSync(join(dir, f), 'utf8');
      expect(src, f).not.toMatch(/(?:THRESHOLD|MIN_CHARS|MAX_[A-Z_]+)\s*=\s*\d/);
    }
    for (const f of ['index.ts', 'prepare.ts']) {
      expect(numericLiterals(readFileSync(join(dir, f), 'utf8')), f).toEqual([]);
    }
    expect(numericLiterals('const x = y > 5 ? "9" : 7; // 8')).toEqual(['5', '7']);
    expect(C.MATCHER_VERSION).toBe(1);
    expect(C.VERBATIM_MIN_CHARS).toBe(24);
    expect(C.FLAG_THRESHOLD).toBe(2);
  });
});
