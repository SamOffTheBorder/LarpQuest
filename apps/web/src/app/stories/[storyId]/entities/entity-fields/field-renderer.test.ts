import { describe, expect, it } from 'vitest';

import { addTag, removeTag } from '@/app/stories/[storyId]/entities/entity-fields/field-renderer';

/**
 * `EntityFieldRenderer` itself is a client component with no
 * React-Testing-Library precedent in this codebase yet (see tasks.md 2.3);
 * its tag-list add/remove logic is extracted as these two pure functions so
 * the behavior is covered directly. Rendering is covered by typecheck +
 * `npm run build`.
 */

describe('addTag', () => {
  it('appends a trimmed tag', () => {
    expect(addTag(['brave'], '  stubborn  ')).toEqual(['brave', 'stubborn']);
  });

  it('does not append a blank tag', () => {
    expect(addTag(['brave'], '   ')).toEqual(['brave']);
  });

  it('does not dedupe, matching the existing JSON-textarea path which stores arrays verbatim', () => {
    expect(addTag(['brave'], 'brave')).toEqual(['brave', 'brave']);
  });

  it('does not mutate the input array', () => {
    const original = ['brave'];
    addTag(original, 'stubborn');
    expect(original).toEqual(['brave']);
  });
});

describe('removeTag', () => {
  it('removes the tag at the given index', () => {
    expect(removeTag(['brave', 'stubborn', 'loyal'], 1)).toEqual(['brave', 'loyal']);
  });

  it('is a no-op for an out-of-range index', () => {
    expect(removeTag(['brave'], 5)).toEqual(['brave']);
  });

  it('does not mutate the input array', () => {
    const original = ['brave', 'stubborn'];
    removeTag(original, 0);
    expect(original).toEqual(['brave', 'stubborn']);
  });
});
