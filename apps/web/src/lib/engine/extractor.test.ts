import { expect, it } from 'vitest';

import { EXTRACTOR_SYSTEM_PROMPT } from '@/lib/engine/extractor';

it('tells the extractor to keep list-like fields current from existing field names and status tables', () => {
  expect(EXTRACTOR_SYSTEM_PROMPT).toMatch(/existing field names/);
  expect(EXTRACTOR_SYSTEM_PROMPT).toMatch(/full updated value/);
  expect(EXTRACTOR_SYSTEM_PROMPT).toMatch(/remove what was lost/);
  expect(EXTRACTOR_SYSTEM_PROMPT).toMatch(/`from` must be the field's full current value exactly as shown, in the\s+same order/);
  expect(EXTRACTOR_SYSTEM_PROMPT).toMatch(/status or summary table/);
});

it('contains no genre, universe or media wording', () => {
  expect(EXTRACTOR_SYSTEM_PROMPT).not.toMatch(/anime|fantasy|sci-?fi|naruto|hunter|novel|manga|rpg|chakra|\bnen\b/i);
});
