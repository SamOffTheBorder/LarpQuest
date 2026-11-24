'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

import {
  cancelPollAction,
  closePollAction,
  confirmPollAction,
  createAndStartPollAction,
  startPollAction,
  type CreatorActionResult,
} from './creator-actions';
import type { PollPanel } from './creator-panel-data';
import { countFor } from './creator-poll-view';
import { useCreatorAction } from './creator-use-action';

const OPTION_SLOTS = 5;

function Message({ result }: { result: CreatorActionResult | null }) {
  if (result === null) return null;
  return (
    <p role="status" className={result.status === 'error' ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}>
      {result.message}
    </p>
  );
}

function PollNotices() {
  return (
    <ul className="list-disc pl-5 text-xs text-muted-foreground">
      <li>The poll title and options are shown to your audience exactly as you write them, without automatic screening.</li>
      <li>
        The winning action goes through the same checks as any other action. If moderation blocks it, it can be sent back
        to you.
      </li>
    </ul>
  );
}

/** A form with only hidden ids and one button, for start, close and cancel. */
function RefButton({
  action,
  storyId,
  pollId,
  label,
  busyLabel,
  variant,
}: {
  action: (formData: FormData) => Promise<CreatorActionResult>;
  storyId: string;
  pollId: string;
  label: string;
  busyLabel: string;
  variant: 'secondary' | 'outline';
}) {
  const { pending, result, onSubmit } = useCreatorAction(action);
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-1">
      <input type="hidden" name="storyId" value={storyId} />
      <input type="hidden" name="pollId" value={pollId} />
      <Button type="submit" size="sm" variant={variant} disabled={pending}>
        {pending ? busyLabel : label}
      </Button>
      <Message result={result} />
    </form>
  );
}

function NewPollForm({ storyId, panel }: { storyId: string; panel: PollPanel }) {
  const { pending, result, onSubmit } = useCreatorAction(createAndStartPollAction);
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <input type="hidden" name="storyId" value={storyId} />
      <input type="hidden" name="turnId" value={panel.turnId} />
      <input type="hidden" name="entityId" value={panel.characterId} />
      <label className="flex flex-col gap-1 text-sm">
        Question
        <Input name="title" maxLength={200} required />
      </label>
      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm">Options (2 to {OPTION_SLOTS})</legend>
        {Array.from({ length: OPTION_SLOTS }, (_, index) => (
          <Input key={index} name="option" maxLength={200} aria-label={`Option ${index + 1}`} required={index < 2} />
        ))}
      </fieldset>
      <label className="flex flex-col gap-1 text-sm">
        Duration in seconds
        <Input
          name="durationSeconds"
          defaultValue={String(panel.defaultDurationSeconds)}
          inputMode="numeric"
          pattern="[0-9]{1,5}"
          className="max-w-40"
        />
      </label>
      <PollNotices />
      <Message result={result} />
      <Button type="submit" variant="secondary" disabled={pending} className="self-start">
        {pending ? 'Starting…' : 'Start poll'}
      </Button>
    </form>
  );
}

function ConfirmForm({ storyId, panel }: { storyId: string; panel: PollPanel }) {
  const { pending, result, onSubmit } = useCreatorAction(confirmPollAction);
  const poll = panel.poll;
  if (poll === null) return null;
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <input type="hidden" name="storyId" value={storyId} />
      <input type="hidden" name="pollId" value={poll.id} />
      {panel.view.needsChoice && (
        <fieldset className="flex flex-col gap-1 text-sm">
          <legend>
            {poll.tallies.every((tally) => tally.count === 0)
              ? 'No votes were cast. Pick the option to submit.'
              : 'It was a tie. Pick the option to submit.'}
          </legend>
          {poll.options.map((option) => (
            <label key={option.id} className="flex items-center gap-2">
              <input type="radio" name="optionId" value={option.id} required className="size-4" />
              {option.text} ({countFor(poll, option.id)})
            </label>
          ))}
        </fieldset>
      )}
      <label className="flex flex-col gap-1 text-sm">
        {panel.view.needsChoice ? 'Action text (optional, defaults to the option you pick)' : 'Action text (you can edit it)'}
        <textarea
          name="content"
          defaultValue={panel.view.winnerText}
          maxLength={1000}
          rows={3}
          className="rounded-md border bg-background p-2"
        />
      </label>
      <PollNotices />
      <p className="text-sm font-medium">Confirming is final. It submits this action and cannot be undone.</p>
      <Message result={result} />
      <Button type="submit" variant="secondary" disabled={pending} className="self-start">
        {pending ? 'Confirming…' : 'Confirm and submit'}
      </Button>
    </form>
  );
}

/** Poll controls for the character this creator controls on the open turn. */
export function PollControls({ storyId, panel }: { storyId: string; panel: PollPanel }) {
  const router = useRouter();
  const { view, poll } = panel;
  const isOpen = !panel.loadFailed && view.stage === 'open';

  useEffect(() => {
    if (!isOpen) return;
    const timer = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(timer);
  }, [isOpen, router]);

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">Polls for {panel.characterName}.</p>
      {panel.loadFailed && <p role="alert">Could not load the current poll. <button type="button" onClick={() => router.refresh()}>Retry</button></p>}
      {!panel.loadFailed && view.blockedReason !== null && <p className="text-sm text-destructive">{view.blockedReason}</p>}

      {!panel.loadFailed && (view.stage === 'none' || view.stage === 'cancelled') && view.canDraft && (
        <>
          {view.stage === 'cancelled' && <p className="text-sm text-muted-foreground">The last poll was cancelled.</p>}
          <NewPollForm storyId={storyId} panel={panel} />
        </>
      )}

      {!panel.loadFailed && poll !== null && view.stage !== 'none' && view.stage !== 'cancelled' && (
        <div className="flex flex-col gap-2 rounded-md border p-3">
          <p className="font-medium">{poll.title}</p>
          <ul className="flex flex-col gap-1 text-sm">
            {poll.options.map((option) => (
              <li key={option.id} className="flex justify-between gap-2">
                <span>{option.text}</span>
                <span>{countFor(poll, option.id)}</span>
              </li>
            ))}
          </ul>
          {view.stage === 'confirmed' && <p className="text-sm">Confirmed and submitted. This poll is finished.</p>}
          {view.stage === 'draft' && <p className="text-sm">Saved as a draft. Not shown to the audience yet.</p>}
          {view.stage === 'open' && <p className="text-sm">Open. The tally updates every few seconds.</p>}
          <div className="flex flex-wrap gap-2">
            {view.canStart && (
              <RefButton
                action={startPollAction}
                storyId={storyId}
                pollId={poll.id}
                label="Start poll"
                busyLabel="Starting…"
                variant="secondary"
              />
            )}
            {view.canClose && (
              <RefButton
                action={closePollAction}
                storyId={storyId}
                pollId={poll.id}
                label="Close early"
                busyLabel="Closing…"
                variant="secondary"
              />
            )}
            {view.canCancel && (
              <RefButton
                action={cancelPollAction}
                storyId={storyId}
                pollId={poll.id}
                label="Cancel poll"
                busyLabel="Cancelling…"
                variant="outline"
              />
            )}
          </div>
          {view.stage === 'closed' && view.showConfirm && <ConfirmForm storyId={storyId} panel={panel} />}
        </div>
      )}
    </div>
  );
}
