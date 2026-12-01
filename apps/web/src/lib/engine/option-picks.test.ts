import { describe, expect, it } from 'vitest';
import { extractOptionsForCharacter, parseOptionPick, resolveOptionPicks } from './option-picks';

describe('option picks', () => {
  it('reads choices after fight standings', () => {
    const chapter = '*Harbor | Duel | Dawn*\n**Before the fight:**\nTerrain.\n## 1. Opening\nThey trade blows.\n## STATUS\n| Character | Side | Condition | Standing |\n|---|---|---|---|\n| Ada | A | Fresh | Fighting |\n**Fight:** Duel — stop 1 of at most 5\n**What moved:** None\n**Open threads:** Duel\n## Options\n### Ada\n1. Advance\n2. Retreat';
    expect([...extractOptionsForCharacter(chapter, 'Ada')!]).toEqual([[1, 'Advance'], [2, 'Retreat']]);
  });
  it.each(['3', '3.', '#3', 'option 3', 'opt 3', 'number 3', ' OPTION 3! '])('parses %s', (text) => {
    expect(parseOptionPick(text)).toEqual([3]);
  });
  it.each(['3 n 2', '3 and 2', '3, 2', '3 & 2', '3/2', 'option 3 and 2', '3 and 2 and 3'])('parses ordered picks %s', (text) => {
    expect(parseOptionPick(text)).toEqual([3, 2]);
  });
  it.each(['0', '10', '3 goblins attack', 'I take option 3 and then run', '3 or 2', ''])('rejects %s', (text) => {
    expect(parseOptionPick(text)).toBeNull();
  });
  const chapter = '## Options — End of Chapter 4\n**Gino (Zyaire\'s friend)**\n1. Go home\ncontinuing carefully\n**2.** Wait\n### Alice\n- 1. Run\n2) Hide';
  it('extracts bold and heading sections, with continuation', () => {
    expect([...extractOptionsForCharacter(chapter, 'Gino Uzumaki')!]).toEqual([[1, 'Go home continuing carefully'], [2, 'Wait']]);
    expect([...extractOptionsForCharacter(chapter, 'alice')!]).toEqual([[1, 'Run'], [2, 'Hide']]);
    expect(extractOptionsForCharacter(chapter, 'Bob')).toBeNull();
  });
  it('accepts a flat list and uses the last Options heading', () => {
    expect([...extractOptionsForCharacter('## Options\n1. Old\n## Options\n1. New\n2. Next', 'Anyone')!]).toEqual([[1, 'New'], [2, 'Next']]);
  });
  it('resolves in order and leaves missing picks unchanged', () => {
    const args = { proposal: '2 n 1', characterName: 'Gino', previousChapterProse: chapter };
    expect(resolveOptionPicks(args)).toEqual({ proposal: 'Option 2 (the player replied "2 n 1"): Wait Then: Option 1 (the player replied "2 n 1"): Go home continuing carefully', resolved: true, previousOptions: '1. Go home continuing carefully\n2. Wait' });
    expect(resolveOptionPicks({ ...args, proposal: '3' })).toEqual({ proposal: '3', resolved: false, previousOptions: '1. Go home continuing carefully\n2. Wait' });
  });
  it.each(['Say:', '  Say:', '**Ask for help**'])('keeps %s in the option body', (continuation) => {
    const prose = `## Options\n### Gino\n1. Approach the guard.\n${continuation}\nTell him you need help.\n2. Hide`;
    expect([...extractOptionsForCharacter(prose, 'Gino')!]).toEqual([[1, `Approach the guard. ${continuation.trim()} Tell him you need help.`], [2, 'Hide']]);
  });
  it('keeps a colon continuation in a flat list', () => {
    expect([...extractOptionsForCharacter('## Options\n1. Approach.\nSay:\nHelp me.\n2. Hide', 'Anyone')!]).toEqual([[1, 'Approach. Say: Help me.'], [2, 'Hide']]);
  });
  it.each(['**Gino**', '**Gino:**', '### Gino', 'Gino:'])('recognizes legacy label %s after a blank', (label) => {
    const prose = `## Options\n### Alice\n1. Wait\n\n${label}\n1. Go\n2. Hide`;
    expect([...extractOptionsForCharacter(prose, 'Gino')!]).toEqual([[1, 'Go'], [2, 'Hide']]);
    expect(resolveOptionPicks({ proposal: '3', characterName: 'Gino', previousChapterProse: prose }).proposal).toBe('3');
  });
  it('does not guess between matching first names', () => {
    expect(extractOptionsForCharacter('## Options\n### Sam One\n1. A\n### Sam Two\n1. B', 'Sam')).toBeNull();
  });
});
