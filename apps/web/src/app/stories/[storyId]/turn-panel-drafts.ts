/**
 * Unsaved textarea text for the turn panel, kept as pure functions so the
 * rules are testable. Drafts belong to one turn: a different turn id always
 * reads as "no drafts", so last turn's text can never reappear in (or be
 * submitted from) the next turn's boxes.
 */

export interface DraftState {
  /** Turn the texts were typed for; null before anything is typed. */
  turnId: string | null;
  /**
   * Text by opaque form key. In the write view the key is the entity id, or
   * 'none' for the story action; in the failed view it is the submission id.
   */
  texts: Record<string, string>;
}

export const emptyDrafts: DraftState = { turnId: null, texts: {} };

/** Drafts that apply to the given turn; empty for any other turn. */
export function draftsForTurn(state: DraftState, turnId: string | null): Record<string, string> {
  return turnId !== null && state.turnId === turnId ? state.texts : {};
}

/** Record an edit. Starts a fresh map when the edit is for a different turn. */
export function withDraft(state: DraftState, turnId: string, key: string, text: string): DraftState {
  const texts = state.turnId === turnId ? state.texts : {};
  return { turnId, texts: { ...texts, [key]: text } };
}

/** Forget the drafts for these keys (they were saved). Other turns are untouched. */
export function withoutDrafts(state: DraftState, turnId: string, keys: string[]): DraftState {
  if (state.turnId !== turnId) return state;
  const texts = { ...state.texts };
  for (const key of keys) delete texts[key];
  return { turnId, texts };
}

/**
 * Keys whose draft differs from the saved text. Compared trimmed, because the
 * server trims on save (engine/turns.ts): trailing whitespace is not a change.
 */
export function dirtyDraftKeys(
  texts: Record<string, string>,
  forms: { key: string; saved: { content: string } | null }[],
): string[] {
  return forms
    .filter((form) => {
      const draft = texts[form.key];
      return draft !== undefined && draft.trim() !== (form.saved?.content ?? '').trim();
    })
    .map((form) => form.key);
}
