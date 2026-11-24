import { matchesCampaignSelector, type CampaignImportConfig } from './campaign-import-config';
import type { SourcePartition } from './campaign-plan-types';

/** Partition source bytes once, retaining each private fragment verbatim. */
export function splitCampaignAudience(sources: Record<string, string>, config: CampaignImportConfig): SourcePartition {
  const publicSources: Record<string, string> = {};
  const privateDocuments: { sourcePath: string; section: string; ordinal: number; markdown: string }[] = [];
  const label = ['GM-private', ...config.sources.privateLabels].map(value => value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')).join('|');
  // The label may sit inside any emphasis (`*`, `_`, `**`, `__`) and take spaces before its colon.
  const marker = new RegExp(`(?<![\\p{L}\\p{N}])[*_]{0,3}(?:${label})[ \\t]*[*_]{0,3}[ \\t]*:`, 'iu');
  const headingLabel = new RegExp(`^[*_]{0,3}(?:${label})(?![\\p{L}\\p{N}])`, 'iu');
  // A leading byte order mark is ignored for classification only; the bytes stay in the output.
  const strip = (line: string) => (line.charCodeAt(0) === 0xFEFF ? line.slice(1) : line);
  const heading = (line: string) => /^ {0,3}(#{1,6})\s+(.+?)\s*#*\s*$/u.exec(strip(line).replace(/\r?\n$/u, ''));
  const item = (line: string) => /^(\s*)(?:[-+*]|\d+[.)])\s+/u.exec(strip(line));
  const quote = (line: string) => /^( {0,3}(?:>\s*)+)/u.exec(strip(line));
  const underline = (line: string) => /^ {0,3}(=+|-+)[ \t]*\r?\n?$/u.exec(strip(line));
  const footnote = (line: string) => /^ {0,3}\[\^[^\]\s]+\]:/u.test(strip(line));
  const depth = (line: string) => (quote(line)?.[0].match(/>/gu) ?? []).length;
  const separator = (line: string) => /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/u.test(line);
  const fenceStart = (line: string) => /^ {0,3}(`{3,}|~{3,})/u.exec(strip(line));
  const indent = (line: string) => (strip(line).match(/^[ \t]*/u)?.[0] ?? '').replace(/\t/gu, '    ').length;
  const markerAt = (text: string) => {
    const found = marker.exec(text);
    if (!found) return -1;
    // Preserve the opening code delimiter with an inline-code marker.
    const prefix = text.slice(0, found.index);
    const ticks = [...prefix.matchAll(/`+/gu)];
    if (ticks.length % 2 === 1) return ticks[ticks.length - 1]!.index!;
    return found.index;
  };
  for (const [sourcePath, markdown] of Object.entries(sources)) {
    if (config.sources.exclude.some(pattern => matchesCampaignSelector(sourcePath, pattern))) continue;
    let ordinal = 0;
    const save = (section: string, text: string) => { if (text) privateDocuments.push({ sourcePath, section, ordinal: ordinal++, markdown: text }); };
    const lines = markdown.match(/[^\n]*\n|[^\n]+$/gu) ?? [];
    // A setext heading is a paragraph followed by an underline of `=` or `-`.
    const setextAt = (k: number): { end: number; level: number } | null => {
      const first = lines[k]!;
      if (!first.trim() || heading(first) || item(first) || quote(first) || fenceStart(first) || underline(first)) return null;
      let j = k + 1;
      while (j < lines.length && lines[j]!.trim() && !underline(lines[j]!) && !heading(lines[j]!) && !item(lines[j]!) && !quote(lines[j]!) && !fenceStart(lines[j]!)) j++;
      const found = j < lines.length ? underline(lines[j]!) : null;
      return found ? { end: j, level: found[1]![0] === '=' ? 1 : 2 } : null;
    };
    // End of a private heading section: the next heading of the same or a higher level.
    const sectionEnd = (from: number, level: number) => {
      let end = from, fence: string | null = null;
      while (end < lines.length) {
        const next = lines[end]!, fm = fenceStart(next);
        if (fm) {
          if (!fence) fence = fm[1]!;
          else if (fm[1]![0] === fence[0] && fm[1]!.length >= fence.length && /^\s*$/u.test(strip(next).slice(fm[0].length))) fence = null;
        } else if (!fence) {
          const nextHeading = heading(next);
          if (nextHeading && nextHeading[1]!.length <= level) break;
          // Fail closed: only an ATX heading of the same or a higher level ends a private section; a setext underline never does.
        }
        end++;
      }
      return end;
    };
    const first = lines.find(line => line.trim());
    if (config.sources.private.some(pattern => matchesCampaignSelector(sourcePath, pattern)) || (first !== undefined && markerAt(first.trimStart()) === 0)) {
      save('(preamble)', markdown); continue;
    }
    let publicText = '', section = '(preamble)';
    for (let i = 0; i < lines.length;) {
      const line = lines[i]!;
      const f = fenceStart(line);
      if (f) {
        const delimiter = f[1]!;
        let end = i + 1;
        while (end < lines.length) {
          const close = fenceStart(lines[end]!);
          end++;
          if (close && close[1]![0] === delimiter[0] && close[1]!.length >= delimiter.length && /^\s*$/u.test(strip(lines[end - 1]!).slice(close[0].length))) break;
        }
        const block = lines.slice(i, end).join('');
        if (marker.test(block)) save(section, block); else publicText += block;
        i = end; continue;
      }
      const h = heading(line);
      if (h) {
        if (headingLabel.test(h[2]!)) {
          const end = sectionEnd(i + 1, h[1]!.length);
          save(section, lines.slice(i, end).join('')); i = end; continue;
        }
        const pos = markerAt(line);
        if (pos >= 0) { publicText += line.slice(0, pos); save(section, line.slice(pos)); }
        else { publicText += line; section = h[2]!; }
        i++; continue;
      }
      const setext = setextAt(i);
      if (setext) {
        const text = lines.slice(i, setext.end).map(value => strip(value).trim()).join(' ');
        if (headingLabel.test(text)) {
          const end = sectionEnd(setext.end + 1, setext.level);
          save(section, lines.slice(i, end).join('')); i = end; continue;
        }
        const block = lines.slice(i, setext.end).join(''), pos = markerAt(block);
        if (pos === 0) save(section, lines.slice(i, setext.end + 1).join(''));
        else {
          if (pos > 0) { publicText += block.slice(0, pos); save(section, block.slice(pos)); } else { publicText += block; section = text; }
          publicText += lines[setext.end]!;
        }
        i = setext.end + 1; continue;
      }
      if (i + 1 < lines.length && line.includes('|') && separator(lines[i + 1]!)) {
        let end = i + 2;
        while (end < lines.length && lines[end]!.trim() && lines[end]!.includes('|')) end++;
        if (marker.test(line)) save(section, lines.slice(i, end).join(''));
        else {
          publicText += line + lines[i + 1]!;
          for (let j = i + 2; j < end; j++) {
            if (marker.test(lines[j]!)) save(section, lines[j]!); else publicText += lines[j]!;
          }
        }
        i = end; continue;
      }
      const q = quote(line);
      if (q) {
        const pos = markerAt(line);
        if (pos >= 0) {
          const level = depth(line);
          let end = i + 1;
          // A following unprefixed line continues the quoted paragraph (lazy continuation).
          const open = (text: string) => { const found = quote(text); return found !== null && strip(text).slice(found[0].length).trim() !== ''; };
          let paragraph = open(line);
          while (end < lines.length) {
            const next = lines[end]!;
            if (depth(next) >= level) { paragraph = open(next); end++; continue; }
            if (paragraph && next.trim() && !heading(next) && !item(next) && !fenceStart(next) && !quote(next)) { end++; continue; }
            break;
          }
          // Preserve the quote prefix when the label begins its content.
          const start = line.slice(q[0].length, pos).trim() ? pos : 0;
          publicText += line.slice(0, start); save(section, line.slice(start) + lines.slice(i + 1, end).join('')); i = end; continue;
        }
        publicText += line; i++; continue;
      }
      const listItem = item(line);
      if (listItem) {
        let end = i + 1;
        const base = indent(line);
        while (end < lines.length) {
          const next = lines[end]!, nextItem = item(next);
          if (heading(next) || (nextItem && indent(next) <= base)) break;
          if (!next.trim() && (end + 1 === lines.length || !lines[end + 1]!.trim() || indent(lines[end + 1]!) <= base)) break;
          if (next.trim() && indent(next) <= base) break;
          end++;
        }
        const block = lines.slice(i, end).join(''), pos = markerAt(block);
        if (pos >= 0) {
          const start = block.slice(listItem[0].length, pos).trim() ? pos : 0;
          publicText += block.slice(0, start); save(section, block.slice(start));
        } else publicText += block;
        i = end; continue;
      }
      if (footnote(line)) {
        // A footnote definition owns its indented continuation paragraphs, as a list item does.
        let end = i + 1;
        while (end < lines.length) {
          const next = lines[end]!;
          if (!next.trim()) {
            let ahead = end;
            while (ahead < lines.length && !lines[ahead]!.trim()) ahead++;
            if (ahead < lines.length && indent(lines[ahead]!) >= 4) { end = ahead; continue; }
            break;
          }
          if (indent(next) >= 4) { end++; continue; }
          if (lines[end - 1]!.trim() && !heading(next) && !item(next) && !quote(next) && !fenceStart(next) && !footnote(next)) { end++; continue; }
          break;
        }
        const block = lines.slice(i, end).join(''), pos = markerAt(block);
        if (pos >= 0) { publicText += block.slice(0, pos); save(section, block.slice(pos)); } else publicText += block;
        i = end; continue;
      }
      if (!line.trim()) { publicText += line; i++; continue; }
      let end = i + 1;
      while (end < lines.length && lines[end]!.trim() && !heading(lines[end]!) && !item(lines[end]!) && !quote(lines[end]!) && !fenceStart(lines[end]!) && !(end + 1 < lines.length && lines[end]!.includes('|') && separator(lines[end + 1]!))) end++;
      const block = lines.slice(i, end).join(''), pos = markerAt(block);
      if (pos >= 0) { publicText += block.slice(0, pos); save(section, block.slice(pos)); } else publicText += block;
      i = end;
    }
    publicSources[sourcePath] = publicText;
  }
  return { publicSources, privateDocuments };
}
