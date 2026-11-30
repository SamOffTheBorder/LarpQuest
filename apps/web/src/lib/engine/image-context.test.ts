import { describe, expect, it } from 'vitest';
import { buildImagePromptUserPrompt, projectImageContext, projectImageRenderPrompt } from './image-context';

const entity = {
  id: 'e1', story_id: 's1', name: 'Ada', type: 'character',
  data: { gm_secret: 'SECRET_FIELD', description: 'UNKNOWN_VISIBILITY', canon: 'PRIVATE_CANON' },
};
const args = {
  storyId: 's1', touchedEntityIds: ['e1'], entities: [entity],
  chapterProse: "**GM note on this chapter's shape:** SECRET_NOTE\n\nThe gate opens.",
};

describe('public image context', () => {
  it('No GM-only content in image prompt: removes notes and private entity fields', () => {
    const prompt = buildImagePromptUserPrompt(args);
    expect(prompt).toContain('The gate opens.');
    expect(prompt).toContain('Ada');
    expect(prompt).not.toMatch(/SECRET_NOTE|SECRET_FIELD|PRIVATE_CANON/);
  });

  it('Empty touched ids: sends prose only, never every entity', () => {
    const projected = projectImageContext({ ...args, touchedEntityIds: [] });
    expect(projected.entities).toEqual([]);
    expect(buildImagePromptUserPrompt({ ...args, touchedEntityIds: [] })).not.toContain('Ada');
  });

  it('Unknown visibility: excludes all data because current schemas have no reliable public annotation', () => {
    expect(projectImageContext(args).entities).toEqual([{ id: 'e1', name: 'Ada', type: 'character' }]);
    expect(buildImagePromptUserPrompt(args)).not.toContain('UNKNOWN_VISIBILITY');
  });

  it('refuses an entity from another story even when its id is touched', () => {
    expect(projectImageContext({ ...args, entities: [{ ...entity, story_id: 'other' }] }).entities).toEqual([]);
  });

  it('excludes untouched same-story entities', () => {
    expect(projectImageContext({ ...args, touchedEntityIds: ['different'] }).entities).toEqual([]);
  });

  it('strips explicit GM notes from stored/rendered output and refuses notes-only output', () => {
    expect(projectImageRenderPrompt(args.chapterProse)).toBe('The gate opens.');
    expect(() => projectImageRenderPrompt('**GM note:** SECRET_NOTE')).toThrow(/no member-visible prose/);
  });
});


it('exports projection helpers without any prompt proof issuer', async () => {
  const surface = await import('./image-context');
  expect(Object.keys(surface).sort()).toEqual(['buildImagePromptUserPrompt', 'projectImageContext', 'projectImageRenderPrompt']);
});

it('includes only cleaned and capped appearance', () => {
  const input = { ...args, entities: [{ ...entity, data: { appearance: '**GM note:** SECRET_NOTE\n\n' + 'x'.repeat(450), notes: 'SECRET_FIELD' } }] };
  const text = buildImagePromptUserPrompt(input);
  expect(text).toContain('x'.repeat(400));
  expect(text).not.toContain('x'.repeat(401));
  expect(text).not.toMatch(/SECRET_NOTE|SECRET_FIELD/);
});
