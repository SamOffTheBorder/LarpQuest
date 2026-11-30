export function parseOptionPick(text: string): number[] | null {
  const value = text.trim().replace(/[.!?,;:]+\s*$/, '').trim();
  if (!/^(?:(?:option|opt|number)\s+)?#?[1-9](?:\s*(?:,|&|\/|\band\b|\bn\b)\s*#?[1-9])*$/i.test(value)) return null;
  return [...new Set((value.match(/[1-9]/g) ?? []).map(Number))];
}

export function extractOptionsForCharacter(chapterProse: string, characterName: string): Map<number, string> | null {
  const lines = chapterProse.split(/\r?\n/);
  let start = -1;
  let level = 0;
  for (const [index, line] of lines.entries()) {
    const match = line.match(/^\s*(#{1,6})?\s*options(?:\s*[—–-]\s*end of chapter\s+\d+)?\s*#*\s*$/i);
    if (match) { start = index + 1; level = match[1]?.length ?? 0; }
  }
  if (start < 0) return null;
  const sections: { name: string | null; options: Map<number, string> }[] = [];
  let current = { name: null as string | null, options: new Map<number, string>() };
  sections.push(current);
  let option: number | null = null;
  let optionIndent = 0;
  let afterBlank = false;
  for (const line of lines.slice(start)) {
    const trimmed = line.trim();
    if (!trimmed) { afterBlank = true; continue; }
    const indent = line.length - line.trimStart().length;
    const heading = trimmed.match(/^(#{1,6})\s+(.+?)\s*#*$/);
    if (heading && level > 0 && heading[1]!.length <= level) break;
    const item = trimmed.match(/^(?:[-*]\s+)?(?:\*\*)?([1-9])[.)](?:\*\*)?\s+(.+)$/);
    if (item) {
      option = Number(item[1]);
      optionIndent = indent;
      afterBlank = false;
      current.options.set(option, item[2]!.trim());
      continue;
    }
    const name = heading?.[2] ?? trimmed.match(/^\*\*(.+?)\*\*\s*:?$/)?.[1] ?? trimmed.match(/^([^:]+):\s*$/)?.[1];
    if (name && (heading || option === null || (afterBlank && indent <= optionIndent))) {
      current = { name: name.replace(/:$/, '').replace(/\s*\([^)]*\)\s*$/, '').trim(), options: new Map() };
      sections.push(current);
      option = null;
    } else if (option !== null && (!afterBlank || indent > optionIndent)) {
      current.options.set(option, `${current.options.get(option)} ${trimmed}`);
    } else {
      option = null;
    }
    afterBlank = false;
  }
  const named = sections.filter((section) => section.name !== null);
  if (named.length === 0) return current.options.size ? current.options : null;
  const target = characterName.trim().toLowerCase();
  if (!target) return null;
  const exact = named.filter((section) => section.name!.toLowerCase() === target);
  if (exact.length === 1) return exact[0]!.options.size ? exact[0]!.options : null;
  if (exact.length > 1) return null;
  const first = target.split(/\s+/)[0];
  const matches = named.filter((section) => section.name!.toLowerCase().split(/\s+/)[0] === first);
  return matches.length === 1 && matches[0]!.options.size ? matches[0]!.options : null;
}

export function resolveOptionPicks(args: { proposal: string; characterName: string; previousChapterProse: string | null }): { proposal: string; resolved: boolean; previousOptions: string | null } {
  const picks = parseOptionPick(args.proposal);
  const options = args.previousChapterProse === null ? null : extractOptionsForCharacter(args.previousChapterProse, args.characterName);
  const previousOptions = options ? [...options].map(([number, text]) => `${number}. ${text}`).join('\n') : null;
  if (!picks || !options || !picks.every((number) => options.has(number))) return { proposal: args.proposal, resolved: false, previousOptions };
  return { proposal: picks.map((number, index) => `${index ? 'Then: ' : ''}Option ${number} (the player replied ${JSON.stringify(args.proposal)}): ${options.get(number)}`).join(' '), resolved: true, previousOptions };
}
