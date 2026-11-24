import { describe, expect, it } from 'vitest';

import type { EntitySchema, FieldType } from '@/lib/engine/schema';
import {
  buildSheetJson,
  characterSheetExportV1,
  FIELD_FORMATTERS,
  formatSheetMarkdown,
  orderSheetFields,
  sanitizeFileName,
  sheetFileName,
  type VisibleSheet,
} from '@/lib/export/character-sheet';

const schema: EntitySchema = {
  entity_types: {
    hero: {
      label: 'Hero',
      fields: [
        { key: 'zeta', label: 'Zeta Label', type: 'string' },
        { key: 'alpha', type: 'text' },
        { key: 'hp', label: 'Health', type: 'resource', max: 10 },
        { key: 'moves', type: 'capability_list' },
        { key: 'ties', type: 'relationship_map' },
        { key: 'tags', type: 'tag_list' },
      ],
    },
  },
};

const data = {
  extra: 'kept',
  alpha: 'Long\ntext',
  zeta: 'Z',
  hp: { current: 3, max: 10 },
  moves: [{ name: 'Strike', status: 'available', description: 'Hits hard' }],
  ties: { ann_lee: 'ally' },
  tags: ['a', 'b'],
};

function sheet(overrides: Partial<VisibleSheet> = {}): VisibleSheet {
  return {
    entityId: 'e1',
    storyId: 's1',
    name: 'Kira',
    entityType: 'hero',
    status: 'active',
    storyTitle: 'Saga',
    fields: orderSheetFields(data, 'hero', schema),
    privateFields: [],
    ...overrides,
  };
}

describe('orderSheetFields', () => {
  it('uses schema order and labels, then extras', () => {
    const fields = orderSheetFields(data, 'hero', schema);
    expect(fields.map((f) => f.key)).toEqual(['zeta', 'alpha', 'hp', 'moves', 'ties', 'tags', 'extra']);
    expect(fields[0]!.label).toBe('Zeta Label');
    expect(fields[1]!.label).toBe('Alpha');
    expect(fields[6]!.type).toBeNull();
  });

  it('works with no schema', () => {
    expect(orderSheetFields({ b: 1, a: 2 }, 'x', null).map((f) => f.key)).toEqual(['b', 'a']);
  });
});

describe('FIELD_FORMATTERS', () => {
  it('covers all eleven primitives', () => {
    const all: FieldType[] = [
      'string', 'text', 'enum', 'number', 'resource', 'capability_list',
      'relationship_map', 'knowledge_set', 'standing_map', 'tag_list', 'reference',
    ];
    expect(Object.keys(FIELD_FORMATTERS).sort()).toEqual([...all].sort());
  });
});

describe('markdown', () => {
  it('renders visible fields in order', () => {
    const md = formatSheetMarkdown(sheet());
    expect(md.startsWith('# Kira\n')).toBe(true);
    expect(md.indexOf('## Zeta Label')).toBeLessThan(md.indexOf('## Alpha'));
    expect(md).toContain('3 / 10');
    expect(md).toContain('- **Strike** (available)');
    expect(md).toContain('- Ann lee: ally');
    expect(md).toContain('a, b');
    expect(md).toContain('## Extra\n\nkept');
    expect(md).not.toContain('Private (visible to you)');
  });

  it('puts private fields last under their own heading', () => {
    const md = formatSheetMarkdown(
      sheet({ privateFields: [{ key: 'p', label: 'Secret', type: 'text', value: 'hush' }] }),
    );
    expect(md.indexOf('Private (visible to you)')).toBeGreaterThan(md.indexOf('## Extra'));
    expect(md).toContain('## Secret\n\nhush');
  });

  it('keeps a hostile name on one heading line', () => {
    expect(formatSheetMarkdown(sheet({ name: 'A\n## injected' })).split('\n')[0]).toBe('# A ## injected');
  });
});

describe('json', () => {
  it('round-trips the visible fields and validates', () => {
    const json = buildSheetJson(sheet());
    const parsed = characterSheetExportV1.parse(JSON.parse(JSON.stringify(json)));
    expect(parsed.format).toBe('storyforge.character-sheet');
    expect(parsed.version).toBe(1);
    expect(Number.isNaN(Date.parse(parsed.exportedAt))).toBe(false);
    expect(parsed.story).toEqual({ id: 's1', title: 'Saga' });
    expect(parsed.entity).toEqual({ id: 'e1', type: 'hero', name: 'Kira', status: 'active' });
    expect(parsed.fields.map((f) => [f.key, f.value])).toEqual(
      orderSheetFields(data, 'hero', schema).map((f) => [f.key, f.value]),
    );
    expect('privateFields' in parsed).toBe(false);
  });

  it('includes privateFields only when there are some', () => {
    const json = buildSheetJson(
      sheet({ privateFields: [{ key: 'p', label: 'P', type: 'text', value: 'x' }] }),
    );
    expect(json.privateFields).toHaveLength(1);
  });

  it('keeps hostile values raw', () => {
    const json = buildSheetJson(
      sheet({ fields: [{ key: 'a', label: 'A', type: 'string', value: '## <b>x</b>' }] }),
    );
    expect(json.fields[0]!.value).toBe('## <b>x</b>');
  });
});

describe('markdown escaping', () => {
  const hostile = (value: unknown, type: FieldType | null = 'text') =>
    formatSheetMarkdown(sheet({ fields: [{ key: 'k', label: 'K', type, value }] }));

  it('shows a Status line', () => {
    expect(formatSheetMarkdown(sheet())).toContain('\nType: hero\nStatus: active\n');
  });

  it('cannot forge headings, rules or a private section', () => {
    const md = hostile('ok\n## fake\n---\n# Private (visible to you)\n- item\n1. one');
    const lines = md.split('\n');
    expect(lines.filter((l) => l.startsWith('#'))).toEqual(['# Kira', '## K']);
    expect(lines).not.toContain('---');
    expect(lines.some((l) => l.startsWith('- ') || /^\d+\./.test(l))).toBe(false);
  });

  it('neutralises raw HTML, remote images and links', () => {
    const md = hostile('<img src=x onerror=1> ![x](https://evil/x.png) [a](javascript:alert(1))');
    expect(md).not.toContain('<img');
    expect(md).toContain('&lt;img');
    expect(md).not.toMatch(/(?<!\\)!\[/);
    expect(md).not.toMatch(/(?<!\\)\]\(/);
  });

  it('escapes hostile capability and map content too', () => {
    const cap = hostile([{ name: '**x**\n# n', description: '<script>\n## d' }], 'capability_list');
    expect(cap.split('\n').filter((l) => l.startsWith('#'))).toEqual(['# Kira', '## K']);
    expect(cap).not.toContain('<script>');
    const map = hostile({ '# k': '## v\n# w' }, 'relationship_map');
    expect(map.split('\n').filter((l) => l.startsWith('#'))).toEqual(['# Kira', '## K']);
  });

  it('keeps ordinary values and negative numbers readable', () => {
    expect(hostile(-5, 'number')).toContain('## K\n\n-5\n');
  });
});

describe('file names', () => {
  it('strips path and control characters', () => {
    const name = sanitizeFileName('../../etc/pass\\wd\u0000\u001f:*?"<>|');
    expect(name).not.toMatch(/[\\/:*?"<>|\u0000-\u001f]/);
    expect(name).not.toContain('..');
  });
  it('bounds length and falls back', () => {
    expect(sanitizeFileName('x'.repeat(500)).length).toBeLessThanOrEqual(60);
    expect(sanitizeFileName('///')).toBe('character-sheet');
    expect(sanitizeFileName('CON')).toBe('character-sheet');
    expect(sanitizeFileName('')).toBe('character-sheet');
  });
  it('never leaves a lone surrogate when truncating', () => {
    const name = sanitizeFileName(`${'x'.repeat(59)}\u{1F600}tail`);
    expect(() => encodeURIComponent(name)).not.toThrow();
    expect(() => encodeURIComponent(sanitizeFileName('a\ud83dz'))).not.toThrow();
    expect(() => encodeURIComponent(sheetFileName('\ud83d', 'json'))).not.toThrow();
  });
  it('does not split a combining sequence', () => {
    const flag = '\u{1F1EF}\u{1F1F5}';
    expect(sanitizeFileName(`${'x'.repeat(59)}${flag}${flag}`)).toBe(`${'x'.repeat(59)}${flag}`);
  });
  it('rejects reserved Windows names including CON.foo', () => {
    for (const n of ['CON', 'con.foo', 'NUL.txt.bak', 'COM1', 'lpt9.x']) {
      expect(sanitizeFileName(n)).toBe('character-sheet');
    }
    expect(sanitizeFileName('console')).toBe('console');
  });
  it('adds extension and the private suffix', () => {
    expect(sheetFileName('Kira Vale', 'markdown')).toBe('Kira-Vale.md');
    expect(sheetFileName('Kira Vale', 'json', true)).toBe('Kira-Vale-with-private.json');
  });
});
