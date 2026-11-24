'use client';

import { useActionState, useState, useTransition } from 'react';

import {
  draftCharacterWithAiAction,
  saveCharacterDraftAction,
  type CharacterAssistantState,
  type SavedCharacterDraft,
} from '@/app/stories/[storyId]/entities/actions';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { filterExperimentalModelOptions } from '@/lib/ai/roles';
import type { FreeModel } from '@/lib/ai/openrouter-models';
import type { LocalModel } from '@/lib/ai/ollama-models';

const initialState: CharacterAssistantState = { status: 'idle' };

function isSavedDraft(value: unknown): value is SavedCharacterDraft {
  return typeof value === 'object' && value !== null && 'appearance' in value && 'abilities' in value && 'model' in value;
}

function DraftResult({ draft }: { draft: SavedCharacterDraft }) {
  return <div className="rounded bg-muted/50 p-3 text-sm"><p><span className="font-medium">Appearance:</span> {draft.appearance}</p>{draft.backstory !== undefined && draft.backstory.length > 0 && <p className="mt-2 whitespace-pre-wrap"><span className="font-medium">Backstory:</span> {draft.backstory}</p>}{draft.abilities.map((ability) => <div key={ability.name} className="mt-2"><p className="font-medium">{ability.name}</p><p>Limit: {ability.limit}</p><p className="text-xs text-muted-foreground">Why it fits: {ability.rationale}</p></div>)}</div>;
}

export function CharacterAiAssistant({
  storyId, entityId, freeModels, localModels, effectiveModel, savedDraft,
}: {
  storyId: string;
  entityId: string;
  freeModels: FreeModel[];
  localModels: LocalModel[];
  effectiveModel: string;
  savedDraft: unknown;
}) {
  freeModels = filterExperimentalModelOptions(freeModels);
  localModels = filterExperimentalModelOptions(localModels);
  const [model, setModel] = useState(effectiveModel);
  const [state, action, pending] = useActionState(draftCharacterWithAiAction.bind(null, storyId, entityId), initialState);
  const [saving, startSaving] = useTransition();
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const draft = state.status === 'ready' && state.appearance !== undefined && state.abilities !== undefined && state.model !== undefined
    ? { appearance: state.appearance, abilities: state.abilities, model: state.model, ...(state.backstory === undefined ? {} : { backstory: state.backstory }) }
    : null;
  const existing = isSavedDraft(savedDraft) ? savedDraft : null;

  return <section className="flex flex-col gap-3 rounded-md border border-dashed p-3">
    <div><p className="text-sm font-medium">Character co-designer</p><p className="text-xs text-muted-foreground">Choose the model for this draft. It receives every saved reference image plus your world&apos;s canon. Nothing changes the live character sheet until you edit it yourself.</p></div>
    <form action={action} className="flex flex-col gap-2">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="character-model" className="text-sm font-medium">Model for this draft</label>
        <select id="character-model" name="model" value={model} onChange={(event) => setModel(event.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-sm">
          <option value={effectiveModel}>Story default — {effectiveModel}</option>
          {localModels.length > 0 && <optgroup label="Local (Ollama)">{localModels.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</optgroup>}
          {freeModels.length > 0 && <optgroup label="Free OpenRouter">{freeModels.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</optgroup>}
        </select>
      </div>
      <Textarea name="request" rows={2} required placeholder="Draft a grounded appearance and a few beginner abilities for this player character…" />
      <Button type="submit" variant="secondary" disabled={pending}>{pending ? 'Checking canon…' : 'Draft with AI'}</Button>
    </form>
    {state.status === 'error' && <p className="text-sm text-destructive">{state.message}</p>}
    {draft !== null && <div className="flex flex-col gap-2"><DraftResult draft={draft} /><p className="text-xs text-muted-foreground">Generated with <code>{draft.model}</code>.</p><Button type="button" className="self-start" disabled={saving} onClick={() => startSaving(async () => { try { await saveCharacterDraftAction(storyId, entityId, draft); setSaveMessage('Draft saved.'); } catch { setSaveMessage('Could not save the draft.'); } })}>{saving ? 'Saving draft…' : 'Save draft'}</Button>{saveMessage !== null && <p className="text-xs text-muted-foreground">{saveMessage}</p>}</div>}
    {existing !== null && draft === null && <div><p className="mb-1 text-xs font-medium text-muted-foreground">Saved draft · <code>{existing.model}</code></p><DraftResult draft={existing} /></div>}
  </section>;
}
