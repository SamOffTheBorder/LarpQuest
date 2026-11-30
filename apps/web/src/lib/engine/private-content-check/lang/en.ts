import type { LangData } from './index';

/**
 * English language data. Generic function words only; nothing here is tied to
 * any setting, genre or medium. Stemming is light on purpose: it folds the
 * common inflections (plural, past, progressive, possessive) and nothing else.
 */
const STOPWORDS = new Set(
  (
    'a about above after again against all also am an and any are as at be because been before being below ' +
    'between both but by can could did do does doing down during each few for from further had has have having ' +
    'he her here hers herself him himself his how i if in into is it its itself just me more most my myself no ' +
    'nor not now of off on once only or other our ours ourselves out over own same she should so some such than ' +
    'that the their theirs them themselves then there these they this those through to too under until up upon ' +
    'very was we were what when where which while who whom why will with would you your yours yourself yourselves ' +
    'one two said say says saw see seen went go goes gone came come comes get got let like many much must may ' +
    'might shall still even ever never always often yet however though although whether either neither every ' +
    'another around along across behind beside beyond within without toward towards against among near ' +
    "i'm i've i'll i'd you're you've you'll you'd he's she's it's we're we've we'll we'd they're they've they'll they'd " +
    "don't doesn't didn't can't couldn't won't wouldn't shouldn't isn't aren't wasn't weren't haven't hasn't hadn't " +
    "mustn't needn't let's that's there's here's what's who's ain't"
  ).split(/\s+/),
);

const VOWEL = /[aeiouy]/;

export function stemEnglish(word: string): string {
  let w = word.toLowerCase();
  // possessives
  w = w.replace(/'s$/, '').replace(/'$/, '');
  if (w.length <= 3) return w;
  if (w.endsWith('ies') && w.length > 4) w = w.slice(0, -3) + 'y';
  else if (/(s|x|z|ch|sh)es$/.test(w)) w = w.slice(0, -2);
  else if (w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us')) w = w.slice(0, -1);
  const stripSuffix = (suffix: string): void => {
    if (w.endsWith(suffix) && w.length - suffix.length >= 3 && VOWEL.test(w.slice(0, -suffix.length))) {
      w = w.slice(0, -suffix.length);
      // undo a doubled final consonant: stopp -> stop
      if (/([^aeiouy])\1$/.test(w) && !/(ss|ll|zz)$/.test(w)) w = w.slice(0, -1);
    }
  };
  if (w.endsWith('ing')) stripSuffix('ing');
  else if (w.endsWith('ed')) stripSuffix('ed');
  // fold a silent final e so "name", "names" and "named" agree
  if (w.length > 3 && w.endsWith('e')) w = w.slice(0, -1);
  return w;
}

export const en: LangData = { stopwords: STOPWORDS, stem: stemEnglish };
