'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, useTransition, type FormEvent } from 'react';

import {
  openTurnAction,
  recoverStaleGenerationAction,
  submitAction,
} from '@/app/stories/[storyId]/actions';
import { SubmissionForm } from '@/app/stories/[storyId]/submission-form';
import {
  dirtyDraftKeys,
  draftsForTurn,
  emptyDrafts,
  withDraft,
  withoutDrafts,
  type DraftState,
} from '@/app/stories/[storyId]/turn-panel-drafts';
import { DeleteFailedTurnButton } from '@/app/stories/[storyId]/delete-failed-turn-button';
import { applyRecommendedModelFallbackAction } from '@/app/stories/[storyId]/settings-actions';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { TurnPanelStory } from '@/app/stories/[storyId]/turn-panel-story';
import type { Submission, Turn } from '@/lib/engine/turns';
import { RECOMMENDED_FREE_MODEL } from '@/lib/ai/roles';
import { useStoryPresence, useTurnPresence } from '@/lib/realtime/presence';
import {
  characterActionHeading,
  type CharacterActionLabel,
} from '@/lib/turn-prefs/types';
import { getVoiceLabRenderMode, startVoiceLabRender } from '@/lib/voice-lab-render';
import { ChapterProse } from '@/components/chapter-prose';
import { GenerationProgress } from '@/components/generation-progress';
import type { ReactNode } from 'react';

export interface ControlledCharacter {
  id: string;
  name: string;
}

export interface ModelUnavailableSuggestion {
  role: string;
  model: string;
  recommendedModel: string;
}

interface TurnPanelProps {
  dicePanel: ReactNode;
  storyId: string;
  story: TurnPanelStory;
  turn: Turn | null;
  submissions: Submission[];
  userId: string;
  claimedEntityIds: string[];
  /** Characters the viewer controls; drives one action form each. */
  myCharacters: ControlledCharacter[];
  /** Owner/GM, who additionally gets the story-action form. */
  isGM: boolean;
  /** The viewer's chosen heading style for a character-action section. */
  characterActionLabel: CharacterActionLabel;
  recentGenerationDurationsMs: number[];
}

export type GenerationStreamEvent =
  | { type: 'locked' }
  | { type: 'started' }
  | { type: 'chunk'; prose: string }
  | { type: 'done'; chapterId: string; prose: string; turnNumber: number; generationDurationMs: number }
  | {
      type: 'error';
      message: string;
      modelUnavailable?: ModelUnavailableSuggestion;
    };

/** Keep incomplete SSE frames buffered while a fetch body is still arriving. */
export function parseGenerationStreamFrames(buffer: string): {
  events: GenerationStreamEvent[];
  remainder: string;
} {
  const frames = buffer.split('\n\n');
  const remainder = frames.pop() ?? '';
  const events = frames.flatMap((frame) => {
    if (!frame.startsWith('data: ')) return [];
    return [JSON.parse(frame.slice(6)) as GenerationStreamEvent];
  });
  return { events, remainder };
}

export function TurnPanel({
  dicePanel,
  storyId,
  story,
  turn,
  submissions,
  userId,
  claimedEntityIds,
  myCharacters,
  isGM,
  characterActionLabel,
  recentGenerationDurationsMs,
}: TurnPanelProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [streamedProse, setStreamedProse] = useState<string | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [generationStartedAt, setGenerationStartedAt] = useState<number | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [modelUnavailable, setModelUnavailable] = useState<ModelUnavailableSuggestion | null>(() =>
    parseModelUnavailableFailure(turn?.failureReason ?? null),
  );
  const [fallbackPending, startFallbackTransition] = useTransition();
  // Unsaved textarea text, keyed by turn and then by form (entity id, or
  // 'none' for the story action). SubmissionForm is uncontrolled and unmounts
  // while a turn generates, so the panel records every edit here and puts it
  // back after. Keying by turn id means the next turn never sees this text.
  const [draftState, setDraftState] = useState<DraftState>(emptyDrafts);
  const currentTurnId = turn?.id ?? null;
  const drafts = draftsForTurn(draftState, currentTurnId);
  const [unsavedPrompt, setUnsavedPrompt] = useState<{
    names: string[];
    mode: 'lock' | 'retry';
  } | null>(null);
  const [savingDrafts, setSavingDrafts] = useState(false);

  // A new turn starts clean: drop the unsaved-text prompt and any stale drafts.
  useEffect(() => {
    setUnsavedPrompt(null);
    setDraftState((current) => (current.turnId === currentTurnId ? current : emptyDrafts));
  }, [currentTurnId]);

  useEffect(() => {
    if (!isStreaming || generationStartedAt === null) return;
    const update = () => setElapsedMs(Date.now() - generationStartedAt);
    update();
    const timer = window.setInterval(update, 1_000);
    return () => window.clearInterval(timer);
  }, [generationStartedAt, isStreaming]);

  const panelStateKey = isStreaming
    ? 'waiting'
    : turn === null
      ? 'none'
      : turn.status === 'failed'
        ? 'failed'
        : turn.status === 'open'
          ? 'writing'
          : 'waiting';

  // When a write or failed view mounts, put each unsaved draft back in its box.
  useEffect(() => {
    if (panelStateKey !== 'writing' && panelStateKey !== 'failed') return;
    for (const [key, text] of Object.entries(drafts)) {
      const box = document.getElementById(`content-${key}`);
      if (box instanceof HTMLTextAreaElement && box.value !== text) box.value = text;
    }
    // Only on a view switch: typing must not be overwritten by this effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panelStateKey]);

  const estimatedRemainingMs = useMemo(
    () => estimateRemainingMs(elapsedMs, streamedProse, recentGenerationDurationsMs),
    [elapsedMs, recentGenerationDurationsMs, streamedProse],
  );

  const onlineMembers = useStoryPresence(storyId, userId);
  const submittedEntityIds = submissions
    .map((submission) => submission.entityId)
    .filter((id): id is string => id !== null);
  const completeness = useTurnPresence(storyId, turn?.id ?? null, claimedEntityIds, submittedEntityIds);

  function runAction(action: () => Promise<{ status: 'idle' | 'error'; message?: string }>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.status === 'error') {
        setError(result.message ?? 'Something went wrong.');
      }
    });
  }

  async function runGeneration(turnId: string, mode: 'lock' | 'retry') {
    setError(null);
    setModelUnavailable(null);
    setStreamedProse('');
    setIsStreaming(true);
    setElapsedMs(0);
    setGenerationStartedAt(Date.now());

    try {
      const response = await fetch(`/stories/${storyId}/turns/${turnId}/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode }),
      });

      if (response.body === null) {
        throw new Error('No response stream.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }

        buffer += decoder.decode(value, { stream: true });
        const parsed = parseGenerationStreamFrames(buffer);
        buffer = parsed.remainder;

        for (const event of parsed.events) {

          if (event.type === 'started') {
            setElapsedMs(0);
            setGenerationStartedAt(Date.now());
          } else if (event.type === 'chunk') {
            setStreamedProse(event.prose);
          } else if (event.type === 'done' && isGM && getVoiceLabRenderMode() === 'auto') {
            void startVoiceLabRender(event.chapterId, event.prose, storyId, `Chapter ${event.turnNumber}`).catch((cause: unknown) => {
              setError(cause instanceof Error ? cause.message : 'Voice Lab render failed.');
            });
          } else if (event.type === 'error') {
            setError(event.message);
            setModelUnavailable(event.modelUnavailable ?? null);
          }
          // 'locked' and 'done' need no local state — router.refresh() below
          // re-reads the turn/chapter from the server either way.
        }
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Generation failed.');
    } finally {
      setIsStreaming(false);
      setStreamedProse(null);
      setGenerationStartedAt(null);
      router.refresh();
    }
  }

  function applyRecommendedFallback() {
    if (modelUnavailable === null) return;

    startFallbackTransition(async () => {
      const result = await applyRecommendedModelFallbackAction(storyId, modelUnavailable.role);
      if (result.status === 'error') {
        setError(result.message ?? 'Could not apply the model fallback.');
      } else {
        setError(null);
        setModelUnavailable(null);
        router.refresh();
      }
    });
  }

  if (turn === null) {
    if (story.status === 'archived') {
      return (
        <Card>
          <CardContent className="py-6 text-center text-muted-foreground">
            This story is archived and cannot accept new turns.
          </CardContent>
        </Card>
      );
    }

    return (
      <Card>
        <CardContent className="flex items-center justify-between py-6">
          <p className="text-muted-foreground">No turn is currently open.</p>
          <Button disabled={pending} onClick={() => runAction(() => openTurnAction(storyId))}>
            Open next turn
          </Button>
        </CardContent>
        {error !== null && <p role="alert" className="px-6 pb-4 text-sm text-destructive">{error}</p>}
      </Card>
    );
  }

  const mine = submissions.filter((submission) => submission.userId === userId);

  // A story action is the GM's submission with no character attached; a
  // character action carries the entity. Splitting on entityId keeps the two
  // kinds independently editable within one turn.
  const myStoryAction = mine.find((submission) => submission.entityId === null) ?? null;
  const submissionForEntity = (entityId: string) =>
    mine.find((submission) => submission.entityId === entityId) ?? null;

  // Exactly one of three states is shown. Streaming always counts as
  // "waiting", even when the turn row still reads open or failed (a retry).
  const panelState = panelStateKey as 'writing' | 'waiting' | 'failed';
  // recoverStaleGeneration (engine/turns.ts:324) accepts generating and validating.
  const canRecover =
    !isStreaming &&
    (turn.status === 'locked' || turn.status === 'generating' || turn.status === 'validating');

  // Forms shown in the write view, with their saved text.
  const writeForms: { key: string; entityId: string | null; name: string; saved: Submission | null }[] = [
    ...(isGM ? [{ key: 'none', entityId: null, name: 'Story action', saved: myStoryAction }] : []),
    ...myCharacters.map((character) => ({
      key: character.id,
      entityId: character.id,
      name: character.name,
      saved: submissionForEntity(character.id),
    })),
  ];
  // Forms shown in the failed view: the saved submissions, editable before a retry.
  const failedForms: { key: string; entityId: string | null; name: string; saved: Submission | null }[] = (
    isGM
      ? [...submissions].sort((a, b) => Number(a.entityId !== null) - Number(b.entityId !== null))
      : mine
  ).map((submission) => ({
    // Keyed by submission id: two character-less submissions must not share a draft or field id.
    key: submission.id,
    entityId: submission.entityId,
    name:
      submission.entityId === null
        ? 'Story action'
        : (myCharacters.find((item) => item.id === submission.entityId)?.name ?? 'Character action'),
    saved: submission,
  }));
  const activeForms = panelState === 'failed' ? failedForms : writeForms;
  // Trimmed comparison: the server trims on save, so trailing whitespace is no change.
  const dirtyKeys = dirtyDraftKeys(drafts, activeForms);
  const dirtyForms = activeForms.filter((form) => dirtyKeys.includes(form.key));

  function requestGeneration(mode: 'lock' | 'retry') {
    if (turn === null) return;
    if (dirtyForms.length > 0) {
      setUnsavedPrompt({ names: dirtyForms.map((form) => form.name), mode });
      return;
    }
    void runGeneration(turn.id, mode);
  }

  function requestLock() {
    requestGeneration('lock');
  }

  async function saveAndGenerate(mode: 'lock' | 'retry') {
    if (turn === null) return;
    setSavingDrafts(true);
    setError(null);
    try {
      for (const form of dirtyForms) {
        // Prefer the live form so the take-as-fact checkbox travels with it.
        const live = document.getElementById(`content-${form.key}`)?.closest('form');
        const data = live instanceof HTMLFormElement ? new FormData(live) : new FormData();
        if (!(live instanceof HTMLFormElement)) {
          data.set('submissionId', form.saved?.id ?? '');
          data.set('entityId', form.entityId ?? '');
          if (form.saved?.takeAsFact) data.set('takeAsFact', 'on');
        }
        data.set('content', drafts[form.key] ?? '');
        const result = await submitAction(storyId, turn.id, { status: 'idle' }, data);
        if (result.status === 'error') {
          setError(`${form.name}: ${result.message ?? 'Could not save.'}`);
          return;
        }
        // Saved: this box no longer holds unsaved text.
        setDraftState((current) => withoutDrafts(current, turn.id, [form.key]));
      }
      setUnsavedPrompt(null);
      await runGeneration(turn.id, mode);
    } finally {
      setSavingDrafts(false);
    }
  }

  function recordDraft(event: FormEvent<HTMLElement>) {
    if (turn === null) return;
    const box = event.target;
    if (!(box instanceof HTMLTextAreaElement) || !box.id.startsWith('content-')) return;
    const key = box.id.slice('content-'.length);
    const turnId = turn.id;
    setDraftState((current) => withDraft(current, turnId, key, box.value));
    setUnsavedPrompt(null);
  }

  const visibleSaved = isGM
    ? [...submissions].sort((a, b) => Number(a.entityId !== null) - Number(b.entityId !== null))
    : mine;

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <div className="flex flex-col gap-0.5">
          <CardTitle>Turn {story.currentTurn + 1}</CardTitle>
          <p role="status" className="text-xs text-muted-foreground">
            {STATE_HINT[panelState]}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {onlineMembers.length > 0 && (
            <Badge variant="outline">
              {onlineMembers.length} online
            </Badge>
          )}
          <TurnStatusBadge status={turn.status} />
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {dicePanel}
        {turn.sceneSetup !== null && <p className="font-serif text-sm">{turn.sceneSetup}</p>}

        {panelState === 'writing' && (
          <div
            className="flex flex-col gap-4"
            onInput={recordDraft}
          >
            {isGM && (
              <section className="flex flex-col gap-2 rounded-md border border-border p-3">
                <h3 className="text-sm font-semibold">Story action · GM</h3>
                <p className="text-xs text-muted-foreground">
                  Narrate the world: weather, NPCs, consequences. Carries no character.
                </p>
                <SubmissionForm
                  key={`${turn.id}:none`}
                  storyId={storyId}
                  turnId={turn.id}
                  existing={myStoryAction}
                  entityId={null}
                  disabled={savingDrafts}
                  label="What happens in the world?"
                  placeholder="A storm rolls in over the city…"
                />
              </section>
            )}

            {myCharacters.map((character) => (
              <section
                key={character.id}
                className="flex flex-col gap-2 rounded-md border border-border p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">
                    {characterActionHeading(characterActionLabel, character.name)}
                  </h3>
                  <Badge variant="outline">{character.name} · you</Badge>
                </div>
                <SubmissionForm
                  key={`${turn.id}:${character.id}`}
                  storyId={storyId}
                  turnId={turn.id}
                  existing={submissionForEntity(character.id)}
                  entityId={character.id}
                  disabled={savingDrafts}
                  label={`What does ${character.name} do?`}
                  placeholder={`Describe ${character.name}'s action this turn…`}
                  canTakeAsFact={isGM}
                />
              </section>
            ))}

            {!isGM && myCharacters.length === 0 && (
              <p className="text-sm text-muted-foreground">
                You don&apos;t control a character yet. A GM assigns characters from the entities
                page.
              </p>
            )}

            <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
              <p className="text-sm text-muted-foreground">
                {submissions.length} submission{submissions.length === 1 ? '' : 's'} so far
                {completeness.totalClaimed > 0 &&
                  ` · waiting on ${completeness.waitingOn} of ${completeness.totalClaimed}`}
              </p>
              <Button
                disabled={submissions.length === 0 || savingDrafts}
                onClick={requestLock}
              >
                Lock and generate
              </Button>
            </div>
            {unsavedPrompt !== null && unsavedPrompt.mode === 'lock' && (
              <div
                role="alert"
                className="flex flex-col gap-2 rounded-md border border-amber-500/40 bg-amber-500/5 p-3"
              >
                <p className="text-sm">
                  Unsaved text in: <span className="font-medium">{unsavedPrompt.names.join(', ')}</span>.
                  Text that is not submitted is not used by the narrator.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" disabled={savingDrafts} onClick={() => void saveAndGenerate('lock')}>
                    {savingDrafts ? 'Saving…' : 'Save and generate'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={savingDrafts}
                    onClick={() => {
                      setUnsavedPrompt(null);
                      void runGeneration(turn.id, 'lock');
                    }}
                  >
                    Generate without them
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {panelState === 'waiting' && (
          <div className="flex flex-col gap-2">
            <GenerationProgress
              label={isStreaming ? 'Rendering the next chapter…' : 'Rendering the next chapter in another session…'}
            />
            {isStreaming ? (
              <>
                <p className="text-sm text-muted-foreground">
                  The narrator is writing… {formatDuration(elapsedMs)} elapsed
                  {estimatedRemainingMs !== null && ` · about ${formatDuration(estimatedRemainingMs)} remaining`}
                </p>
                {streamedProse !== null && streamedProse.length > 0 && (
                  <p className="whitespace-pre-wrap rounded-md bg-muted p-3 font-serif text-sm leading-relaxed">
                    {streamedProse}
                  </p>
                )}
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                Generation is in progress in another session. This page will update when it&apos;s
                ready.
              </p>
            )}
            {visibleSaved.length > 0 && (
              <ul className="flex flex-col gap-1 rounded-md border border-border p-3">
                {visibleSaved.map((submission) => {
                  const character = myCharacters.find((item) => item.id === submission.entityId);
                  const who =
                    submission.entityId === null
                      ? 'Story action'
                      : (character?.name ?? 'Character action');
                  return (
                    <li key={submission.id} className="text-sm">
                      <span className="font-medium">{who}:</span>{' '}
                      <span className="whitespace-pre-wrap text-muted-foreground">
                        {submission.content}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="text-xs text-muted-foreground">
              {submissions.length} submission{submissions.length === 1 ? '' : 's'} saved. Saved
              submissions are kept if generation fails. Text you typed but did not submit stays in
              this page and returns to its box afterwards, unless you reload.
            </p>
            {isGM && canRecover && (
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                onClick={() => {
                  setError(null);
                  startTransition(async () => {
                    const result = await recoverStaleGenerationAction(storyId, turn.id);
                    if (result.status === 'error') setError(result.message ?? 'Generation is still active.');
                    else router.refresh();
                  });
                }}
              >
                {pending ? 'Checking…' : 'Recover stalled generation'}
              </Button>
            )}
          </div>
        )}

        {panelState === 'failed' && (
          <div className="flex flex-col gap-3" onInput={recordDraft}>
            <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3">
              <p className="text-sm font-semibold">Your submissions are saved.</p>
              <p className="text-sm text-destructive">
                Generation failed: {turn.failureReason ?? 'Unknown error.'}
              </p>
            </div>
            <section className="flex flex-col gap-2 rounded-md border border-border p-3">
              <h3 className="text-sm font-semibold">Edit choices before retrying</h3>
              <p className="text-xs text-muted-foreground">{isGM ? 'Edit any submitted choice, then retry generation.' : 'Your submitted choices are still here. Update them, then retry generation.'}</p>
              {(isGM
                ? [...submissions].sort((a, b) => Number(a.entityId !== null) - Number(b.entityId !== null))
                : mine
              ).map((submission) => {
                const character = myCharacters.find((item) => item.id === submission.entityId);
                const label = submission.entityId === null
                  ? 'What happens in the world?'
                  : `What does ${character?.name ?? 'this character'} do?`;
                return <SubmissionForm key={`${turn.id}:${submission.id}`} storyId={storyId} turnId={turn.id} existing={submission} entityId={submission.entityId} fieldKey={submission.id} label={label} canTakeAsFact={isGM} disabled={savingDrafts} />;
              })}
            </section>
            {modelUnavailable !== null && (
              <section className="flex flex-col gap-2 rounded-md border border-amber-500/40 bg-amber-500/5 p-3">
                <p className="text-sm">
                  The configured <span className="font-medium">{modelRoleLabel(modelUnavailable.role)}</span>{' '}
                  model <code className="rounded bg-muted px-1">{modelUnavailable.model}</code> is no
                  longer available for free.
                </p>
                {isGM ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={fallbackPending}
                      onClick={applyRecommendedFallback}
                    >
                      {fallbackPending
                        ? 'Applying fallback…'
                        : `Use recommended free fallback (${modelUnavailable.recommendedModel})`}
                    </Button>
                    <span className="text-xs text-muted-foreground">
                      This changes only the affected role.
                    </span>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Ask the GM to apply the recommended free fallback in the story&apos;s model settings.
                  </p>
                )}
              </section>
            )}
            {turn.partialProse !== null && (
              <div className="rounded-md bg-muted p-3 text-sm text-muted-foreground">
                <p className="mb-2 font-medium">Partial draft:</p>
                <ChapterProse className="max-w-none text-sm text-muted-foreground">
                  {turn.partialProse}
                </ChapterProse>
              </div>
            )}
            {unsavedPrompt !== null && unsavedPrompt.mode === 'retry' && (
              <div
                role="alert"
                className="flex flex-col gap-2 rounded-md border border-amber-500/40 bg-amber-500/5 p-3"
              >
                <p className="text-sm">
                  Unsaved text in: <span className="font-medium">{unsavedPrompt.names.join(', ')}</span>.
                  Text that is not submitted is not used by the narrator.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" disabled={savingDrafts} onClick={() => void saveAndGenerate('retry')}>
                    {savingDrafts ? 'Saving…' : 'Save and retry'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={savingDrafts}
                    onClick={() => {
                      setUnsavedPrompt(null);
                      void runGeneration(turn.id, 'retry');
                    }}
                  >
                    Retry without them
                  </Button>
                </div>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Button disabled={savingDrafts} onClick={() => requestGeneration('retry')}>Retry generation</Button>
              {isGM && <DeleteFailedTurnButton storyId={storyId} turnId={turn.id} />}
            </div>
          </div>
        )}

        {error !== null && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

const STATE_HINT = {
  writing: 'Write your actions, then lock and generate.',
  waiting: 'The chapter is being written.',
  failed: 'Generation failed. Review and retry.',
} as const;

function modelRoleLabel(role: string): string {
  return role.charAt(0).toUpperCase() + role.slice(1);
}

function parseModelUnavailableFailure(failureReason: string | null): ModelUnavailableSuggestion | null {
  if (failureReason === null) return null;

  const match = /^The configured ([a-z_]+) model "([^"]+)" is unavailable for free\./i.exec(
    failureReason,
  );
  if (match === null || match[2] === RECOMMENDED_FREE_MODEL) return null;

  return {
    role: match[1]!,
    model: match[2]!,
    recommendedModel: RECOMMENDED_FREE_MODEL,
  };
}

function TurnStatusBadge({ status }: { status: Turn['status'] }) {
  if (status === 'failed') {
    return <Badge variant="destructive">Failed</Badge>;
  }

  if (status === 'generating' || status === 'locked' || status === 'validating') {
    return <Badge variant="warning">Generating</Badge>;
  }

  return <Badge variant="success">Open</Badge>;
}

export function estimateRemainingMs(
  elapsedMs: number,
  streamedProse: string | null,
  recentDurationsMs: readonly number[],
): number | null {
  const validHistory = recentDurationsMs.filter((duration) => Number.isFinite(duration) && duration >= 0);
  const sorted = [...validHistory].sort((a, b) => a - b);
  const historicalTotal = sorted.length > 0 ? sorted[Math.floor(sorted.length / 2)]! : 120_000;
  const words = streamedProse?.trim().split(/\s+/).filter(Boolean).length ?? 0;

  if (words >= 50 && elapsedMs > 0) {
    const projectedTotal = Math.max(historicalTotal, Math.round((1_200 / words) * elapsedMs));
    return Math.max(0, projectedTotal - elapsedMs);
  }

  return Math.max(0, historicalTotal - elapsedMs);
}

export function formatDuration(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1_000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`;
}
