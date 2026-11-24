import type { CampaignImportConfig } from './campaign-import-config';

export type CharacterSheetSettings = NonNullable<CampaignImportConfig['sources']['characterSheets']>;
export interface ConfiguredCharacterSheet { name: string; sourcePath: string; type: string; data: Record<string, string> }
export interface CharacterSheetResult {
  entities: ConfiguredCharacterSheet[];
  unmapped: { sourcePath: string; heading: string }[];
  issues: { sourcePaths: string[]; message: string }[];
}

/** Extract sections from the already audience-partitioned public sources. */
export function extractConfiguredCharacterSheets(publicSources: Record<string, string>, config: CharacterSheetSettings): CharacterSheetResult {
  const result: CharacterSheetResult = { entities: [], unmapped: [], issues: [] };
  const names = new Map<string, string>();
  const prefix = `${config.directory}/`;
  const trimBlankLines = (body: string) => {
    if (/^\s*$/u.test(body)) return '';
    return body.replace(/^(?:[\t ]*(?:\r\n|\n|\r))+/u, '').replace(/(?:(?:\r\n|\n|\r)[\t ]*)+$/u, '');
  };
  for (const sourcePath of Object.keys(publicSources).sort()) {
    if (!sourcePath.startsWith(prefix)) continue;
    const filename = sourcePath.slice(prefix.length);
    if (filename.includes('/') || !/\.md$/iu.test(filename) || config.exclude.includes(filename)) continue;
    const markdown = publicSources[sourcePath]!;
    const headings: { level: number; text: string; start: number; end: number }[] = [];
    let fence: string | undefined;
    for (const line of markdown.matchAll(/[^\r\n]*(?:\r\n|\n|\r|$)/gu)) {
      if (!line[0]) continue;
      const text = line[0].replace(/\r\n$|\n$|\r$/u, '');
      const marker = /^ {0,3}(`{3,}|~{3,})/u.exec(text)?.[1];
      if (marker !== undefined) {
        if (fence === undefined) fence = marker;
        else if (marker[0] === fence[0] && marker.length >= fence.length && /^ {0,3}(?:`+|~+)[ \t]*$/u.test(text)) fence = undefined;
        continue;
      }
      if (fence !== undefined) continue;
      const heading = /^(#{1,2})[ \t]+(.+?)[ \t]*#*[ \t]*$/u.exec(text);
      if (heading) headings.push({ level: heading[1]!.length, text: heading[2]!.trim(), start: line.index, end: line.index + line[0].length });
    }
    const title = headings.find((h) => h.level === 1);
    if (!title) { result.issues.push({ sourcePaths: [sourcePath], message: 'Missing level-one heading' }); continue; }
    const previous = names.get(title.text.toLowerCase());
    if (previous !== undefined) result.issues.push({ sourcePaths: [previous, sourcePath], message: 'Duplicate sheet name' });
    else names.set(title.text.toLowerCase(), sourcePath);
    const data: Record<string, string> = {};
    const sections = headings.filter((h) => h.level === 2 && h.start > title.start);
    const preamble = trimBlankLines(markdown.slice(title.end, sections[0]?.start ?? markdown.length));
    if (config.preambleField && preamble) data[config.preambleField] = preamble;
    sections.forEach((section, index) => {
      const heading = section.text.toLowerCase();
      const mapping = config.sections.find((s) => heading === s.heading.toLowerCase() || heading.startsWith(`${s.heading.toLowerCase()} (`));
      if (!mapping) { result.unmapped.push({ sourcePath, heading: section.text }); return; }
      const body = trimBlankLines(markdown.slice(section.end, sections[index + 1]?.start ?? markdown.length));
      if (body) data[mapping.field] = body;
    });
    result.entities.push({ name: title.text, sourcePath, type: config.type, data });
  }
  return result;
}
