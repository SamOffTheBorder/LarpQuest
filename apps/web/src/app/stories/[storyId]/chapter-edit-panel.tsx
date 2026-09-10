'use client';

import { useState, useTransition } from 'react';

import {
  editChapterProseAction,
  reviseChapterAction,
  type EditChapterProseActionState,
} from '@/app/stories/[storyId]/rollback-actions';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

/**
 * Owner/GM in-place chapter editor, collapsed by default on the chapter card.
 * Two paths, both editing the existing chapter row and turn number:
 *   - Save prose: overwrite the text by hand.
 *   - Revise with narrator: give an instruction, the narrator rewrites it.
 * Both reconcile entity state and re-queue extraction server-side.
 */
export function ChapterEditPanel({
  storyId,
  chapterId,
  turnNumber,
  prose,
}: {
  storyId: string;
  chapterId: string;
  turnNumber: number;
  prose: string;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(prose);
  const [instruction, setInstruction] = useState('');
  const [savePending, startSave] = useTransition();
  const [revisePending, startRevise] = useTransition();
  const [result, setResult] = useState<
    { kind: 'ok'; text: string } | { kind: 'error'; text: string } | null
  >(null);

  function summarize(state: EditChapterProseActionState): string {
    if (state.changed === false) return 'No change — prose was identical.';
    const conflicts =
      state.conflictCount && state.conflictCount > 0
        ? `, ${state.conflictCount} field${state.conflictCount === 1 ? '' : 's'} left unchanged (edited by a later chapter)`
        : '';
    return `Saved. Reversed ${state.reversedCount ?? 0} extracted change${
      state.reversedCount === 1 ? '' : 's'
    }${conflicts}. State will re-extract.`;
  }

  function runSave() {
    setResult(null);
    startSave(async () => {
      const state = await editChapterProseAction(storyId, chapterId, draft);
      setResult(
        state.status === 'error'
          ? { kind: 'error', text: state.message ?? 'Something went wrong.' }
          : { kind: 'ok', text: summarize(state) },
      );
    });
  }

  function runRevise() {
    setResult(null);
    startRevise(async () => {
      const state = await reviseChapterAction(storyId, chapterId, instruction);
      if (state.status === 'error') {
        setResult({ kind: 'error', text: state.message ?? 'The narrator revision failed.' });
        return;
      }
      setInstruction('');
      setResult({ kind: 'ok', text: summarize(state) });
    });
  }

  const busy = savePending || revisePending;

  return (
    <div className="w-full border-t pt-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="text-xs font-medium text-muted-foreground underline underline-offset-2"
      >
        {open ? 'Close editor' : `Edit Chapter ${turnNumber}`}
      </button>

      {open && (
        <div className="mt-3 flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <label
              htmlFor={`prose-${chapterId}`}
              className="text-sm font-medium"
            >
              Prose
            </label>
            <Textarea
              id={`prose-${chapterId}`}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              rows={12}
              className="font-serif text-sm"
            />
            <div className="flex items-center gap-2">
              <Button size="sm" onClick={runSave} disabled={busy}>
                {savePending ? 'Saving…' : 'Save prose'}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setDraft(prose)}
                disabled={busy || draft === prose}
              >
                Reset
              </Button>
            </div>
          </div>

          <div className="flex flex-col gap-2 border-t pt-3">
            <label
              htmlFor={`revise-${chapterId}`}
              className="text-sm font-medium"
            >
              Revise with the narrator
            </label>
            <p className="text-xs text-muted-foreground">
              Describe the change; the narrator rewrites this chapter against the same
              story state. Replaces the prose above.
            </p>
            <Textarea
              id={`revise-${chapterId}`}
              value={instruction}
              onChange={(event) => setInstruction(event.target.value)}
              rows={3}
              placeholder="e.g. Cut the second scene and end on Sammy's line."
            />
            <Button
              size="sm"
              variant="outline"
              onClick={runRevise}
              disabled={busy || instruction.trim().length === 0}
            >
              {revisePending ? 'Revising…' : 'Revise with narrator'}
            </Button>
          </div>

          {result !== null && (
            <p
              className={
                result.kind === 'error'
                  ? 'text-sm text-destructive'
                  : 'text-sm text-muted-foreground'
              }
            >
              {result.text}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
