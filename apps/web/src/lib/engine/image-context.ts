import { untrustedSections } from '@/lib/ai/untrusted';
import { stripGmNotes } from '@/lib/markdown/gm-notes';

export interface ImagePromptEntityContext {
  id: string;
  story_id: string;
  type: string;
  name: string;
  data?: unknown;
}

export interface BuildImagePromptArgs {
  storyId: string;
  chapterProse: string;
  touchedEntityIds: readonly string[];
  entities: readonly ImagePromptEntityContext[];
}

/**
 * Sole projection for image text and render inputs. Entity pages expose name
 * and type to members. Field schemas currently have no visibility annotation:
 * even schema-declared data is unknown, so NONE of it crosses this boundary.
 * Do not infer public visibility from a field name, label or primitive type.
 */
export function projectImageContext(args: BuildImagePromptArgs) {
  const touched = new Set(args.touchedEntityIds);
  return {
    chapterProse: stripGmNotes(args.chapterProse),
    entities: args.entities
      .filter((entity) => entity.story_id === args.storyId && touched.has(entity.id))
      .map((entity) => ({ id: entity.id, name: stripGmNotes(entity.name), type: stripGmNotes(entity.type) })),
  };
}

export function buildImagePromptUserPrompt(args: BuildImagePromptArgs): string {
  const context = projectImageContext(args);
  const entitySection = context.entities.length > 0
    ? context.entities.map((entity) => `- ${entity.name} (${entity.type})`).join('\n')
    : '(no touched entities)';
  return [
    untrustedSections([
      { heading: 'Chapter', untrusted: context.chapterProse },
      { heading: 'Entities', untrusted: entitySection },
    ]),
    'Write image-generation prompts for this chapter.',
  ].join('\n\n');
}

/** Also applied before storing new prompt outputs and before rendering. */
export function projectImageRenderPrompt(prompt: string): string {
  const cleaned = stripGmNotes(prompt);
  if (cleaned.length === 0) throw new Error('Image prompt contains no member-visible prose.');
  return cleaned;
}

