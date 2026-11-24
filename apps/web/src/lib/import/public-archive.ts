import { stripPrivateSections } from './private-content';

/** Cross-reference documents can repeat unmarked GM secrets; omit them conservatively. */
export function buildMemberArchiveDocuments(documents: Readonly<Record<string, string>>) {
  const privateNames = ['gm.md', 'canon-exceptions.md'];
  const referencesPrivateSource = (content: string) => privateNames.some((name) =>
    content.toLocaleLowerCase().includes(name));
  return Object.fromEntries(Object.entries(documents).filter(([path, content]) => {
    const name = path.replaceAll('\\', '/').split('/').at(-1) ?? '';
    return !privateNames.includes(name.toLocaleLowerCase()) && !referencesPrivateSource(content);
  }).map(([path, content]) => [path, stripPrivateSections(content).markdown]));
}
