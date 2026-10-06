'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, useTransition } from 'react';

import { openTurnAction, recoverStaleGenerationAction } from '@/app/stories/[storyId]/actions';
import { SubmissionForm } from '@/app/stories/[storyId]/submission-form';
import { DeleteFailedTurnButton } from '@/app/stories/[storyId]/delete-failed-turn-button';
import { applyRecommendedModelFallbackAction } from '@/app/stories/[storyId]/settings-actions';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { Story } from '@/lib/engine/stories';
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
  storyId: string;
  story: Story;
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

  useEffect(() => {
    if (!isStreaming || generationStartedAt === null) return;
    const update = () => setElapsedMs(Date.now() - generationStartedAt);
    update();
    const timer = window.setInterval(update, 1_000);
    return () => window.clearInterval(timer);
  }, [generationStartedAt, isStreaming]);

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
        {error !== null && <p className="px-6 pb-4 text-sm text-destructive">{error}</p>}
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

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle>Turn {story.currentTurn + 1}</CardTitle>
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
        {turn.sceneSetup !== null && <p className="font-serif text-sm">{turn.sceneSetup}</p>}

        {turn.status === 'open' && (
          <>
            {isGM && (
              <section className="flex flex-col gap-2 rounded-md border border-border p-3">
                <h3 className="text-sm font-semibold">GM — Story action</h3>
                <p className="text-xs text-muted-foreground">
                  Narrate the world: weather, NPCs, consequences. Carries no character.
                </p>
                <SubmissionForm
                  storyId={storyId}
                  turnId={turn.id}
                  existing={myStoryAction}
                  entityId={null}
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
                <h3 className="text-sm font-semibold">
                  {characterActionHeading(characterActionLabel, character.name)}
                </h3>
                <SubmissionForm
                  storyId={storyId}
                  turnId={turn.id}
                  existing={submissionForEntity(character.id)}
                  entityId={character.id}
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

            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">
                {submissions.length} submission{submissions.length === 1 ? '' : 's'} so far
                {completeness.totalClaimed > 0 &&
                  ` · waiting on ${completeness.waitingOn} of ${completeness.totalClaimed}`}
              </p>
              <Button
                disabled={isStreaming || submissions.length === 0}
                onClick={() => runGeneration(turn.id, 'lock')}
              >
                {isStreaming ? 'Generating…' : 'Lock and generate'}
              </Button>
            </div>
          </>
        )}

        {isStreaming && (
          <div className="flex flex-col gap-2">
            <GenerationProgress label="Rendering the next chapter…" />
            <p className="text-sm text-muted-foreground">
              The narrator is writing… {formatDuration(elapsedMs)} elapsed
              {estimatedRemainingMs !== null && ` · about ${formatDuration(estimatedRemainingMs)} remaining`}
            </p>
            {streamedProse !== null && streamedProse.length > 0 && (
              <p className="whitespace-pre-wrap rounded-md bg-muted p-3 font-serif text-sm leading-relaxed">
                {streamedProse}
              </p>
            )}
          </div>
        )}

        {!isStreaming && (turn.status === 'locked' || turn.status === 'generating') && (
          <div className="flex flex-col gap-2">
            <GenerationProgress label="Rendering the next chapter in another session…" />
            <p className="text-sm text-muted-foreground">
              Generation is in progress in another session. This page will update when it&apos;s
              ready.
            </p>
            {isGM && (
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

        {!isStreaming && turn.status === 'failed' && (
          <div className="flex flex-col gap-2">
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
                return <SubmissionForm key={submission.id} storyId={storyId} turnId={turn.id} existing={submission} entityId={submission.entityId} label={label} canTakeAsFact={isGM} />;
              })}
            </section>
            <p className="text-sm text-destructive">
              Generation failed: {turn.failureReason ?? 'Unknown error.'}
            </p>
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
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => runGeneration(turn.id, 'retry')}>Retry generation</Button>
              {isGM && <DeleteFailedTurnButton storyId={storyId} turnId={turn.id} />}
            </div>
          </div>
        )}

        {error !== null && <p className="text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
  );
}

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
