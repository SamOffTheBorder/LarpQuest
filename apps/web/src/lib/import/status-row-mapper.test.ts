import { describe, expect, it } from 'vitest';
import { parseChakraCell, mapStatusRowToFieldUpdates } from './status-row-mapper';

describe('parseChakraCell', () => {
  it.each([
    ['41/55 (Winded)', { current: 41, max: 55 }],
    ['Full (55/55)', { current: 55, max: 55 }],
    ['84/90 (Fresh)', { current: 84, max: 90 }],
    ['49/55 (Winded) → chakra recovers on the road', { current: 49, max: 55 }],
    ['64/90 (Winded) → recovers on the road', { current: 64, max: 90 }],
  ] as const)('parses %s', (raw, expected) => {
    expect(parseChakraCell(raw)).toEqual(expected);
  });

  it('returns null for a bare "Full" with no fraction', () => {
    expect(parseChakraCell('Full')).toBeNull();
  });

  it('returns null for unparseable prose', () => {
    expect(parseChakraCell('Assume Fresh-to-Winded')).toBeNull();
  });

  it('returns null for an em-dash placeholder', () => {
    expect(parseChakraCell('—')).toBeNull();
  });
});

describe('mapStatusRowToFieldUpdates', () => {
  it('maps location, condition, and chakra columns to their entity fields', () => {
    const updates = mapStatusRowToFieldUpdates({
      character: 'Sammy',
      fields: { location: 'Konohagakure', condition: 'Healthy.', chakra: 'Full (55/55)' },
    });
    expect(updates).toEqual([
      { field: 'current_state_location', to: 'Konohagakure' },
      { field: 'current_state_condition', to: 'Healthy.' },
      { field: 'chakra_pool', to: { current: 55, max: 55 } },
    ]);
  });

  it('never maps the "change" column to a field', () => {
    const updates = mapStatusRowToFieldUpdates({
      character: 'Sammy',
      fields: { location: 'X', change: 'Learned a new fire technique this chapter.' },
    });
    expect(updates.find((u) => u.field === 'change')).toBeUndefined();
    expect(updates).toEqual([{ field: 'current_state_location', to: 'X' }]);
  });

  it('skips an em-dash placeholder cell rather than writing it as a literal value', () => {
    const updates = mapStatusRowToFieldUpdates({
      character: 'Sammy',
      fields: { location: 'X', condition: '—' },
    });
    expect(updates).toEqual([{ field: 'current_state_location', to: 'X' }]);
  });

  it('skips a chakra cell that fails to parse rather than guessing', () => {
    const updates = mapStatusRowToFieldUpdates({
      character: 'Ino',
      fields: { location: 'Forest of Death', chakra: 'Assume Fresh-to-Winded' },
    });
    expect(updates).toEqual([{ field: 'current_state_location', to: 'Forest of Death' }]);
  });

  it('returns an empty array for a row with no recognized columns', () => {
    expect(mapStatusRowToFieldUpdates({ character: 'X', fields: {} })).toEqual([]);
  });
});
