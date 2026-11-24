'use client';

import { useActionState } from 'react';

import { submitAction, type TurnActionState } from '@/app/stories/[storyId]/actions';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import type { Submission } from '@/lib/engine/turns';

const initialState: TurnActionState = { status: 'idle' };

export function SubmissionForm({
  storyId,
  turnId,
  existing,
  entityId = null,
  fieldKey,
  label,
  placeholder,
  canTakeAsFact = false,
  disabled = false,
}: {
  storyId: string;
  turnId: string;
  existing: Submission | null;
  /** Fixed entity this form submits for; null submits with no entity attached. */
  entityId?: string | null;
  /** Draft key and textarea id suffix; defaults to the entity id ('none' for the story action). */
  fieldKey?: string;
  label?: string;
  placeholder?: string;
  /** Owner/GM on a character section: show the "take as fact" bypass. */
  canTakeAsFact?: boolean;
  /** Disables this form's own Submit (the panel is saving or generating). */
  disabled?: boolean;
}) {
  const boundAction = submitAction.bind(null, storyId, turnId);
  const [state, action, pending] = useActionState(boundAction, initialState);

  const fieldId = `content-${fieldKey ?? entityId ?? 'none'}`;
  const resolvedLabel = label ?? 'What do you do?';

  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="submissionId" value={existing?.id ?? ''} />
      <input type="hidden" name="entityId" value={entityId ?? ''} />
      <label htmlFor={fieldId} className="text-sm font-medium">
        {resolvedLabel}
        {existing !== null && ' (editing)'}
      </label>
      <Textarea
        id={fieldId}
        name="content"
        defaultValue={existing?.content ?? ''}
        placeholder={placeholder ?? "Describe your character's action this turn…"}
        required={entityId !== null}
        rows={3}
      />
      {canTakeAsFact && entityId !== null && (
        <label className="flex items-start gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            name="takeAsFact"
            defaultChecked={existing?.takeAsFact ?? false}
            className="mt-0.5"
          />
          <span>
            Take as fact — bypass rules. The narrator treats this action as having happened;
            the plausibility check is skipped and the override is recorded.
          </span>
        </label>
      )}
      {state.status === 'error' && <p className="text-sm text-destructive">{state.message}</p>}
      <Button type="submit" variant="secondary" disabled={pending || disabled} className="self-start">
        {pending ? 'Saving…' : existing !== null ? 'Update submission' : 'Submit'}
      </Button>
    </form>
  );
}
