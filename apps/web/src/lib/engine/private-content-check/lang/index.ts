import { en } from './en';

export interface LangData {
  stopwords: ReadonlySet<string>;
  stem(lowercaseWord: string): string;
}

/** Language dispatch table. Add a language by adding an entry; no other code changes. */
const LANGS: Record<string, LangData> = { en };

export const DEFAULT_LANG = 'en';

export function getLang(code?: string): LangData {
  return (code !== undefined && LANGS[code]) || LANGS[DEFAULT_LANG]!;
}
