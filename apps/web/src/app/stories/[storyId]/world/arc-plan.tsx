'use client';

import { useActionState, useEffect, useState } from 'react';

import {
  draftArcPlanAction,
  fireBeatAction,
  reviseArcPlanAction,
  setArcPlanAction,
  voidBeatAction,
} from '@/app/stories/[storyId]/world/actions';
import {
  initialArcPlanDraftState,
  initialArcPlanState,
  type ArcPlanActionState,
  type ArcPlanDraftActionState,
} from '@/app/stories/[storyId]/world/action-state';
import type { ArcEntry, ArcPlan, Beat } from '@/lib/engine/world-authoring';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

interface DraftBeat {
  summary: string;
  trigger: string;
  status: Beat['status'];
  locked: boolean;
  revisionNote?: string;
}

interface DraftArc {
  name: string;
  summary: string;
  characters: string;
  kind: ArcEntry['kind'];
  chaptersAway: string;
  active: boolean;
  track: string;
  startsAfter: string;
  visibility: 'shared' | 'gm_private';
  beats: DraftBeat[];
}

function toDraft(arc: ArcEntry): DraftArc {
  return {
    name: arc.name,
    summary: arc.summary,
    characters: arc.characters.join(', '),
    kind: arc.kind,
    chaptersAway: String(arc.chaptersAway),
    active: arc.active === true,
    track: arc.track ?? '',
    startsAfter: arc.startsAfter ?? '',
    visibility: arc.visibility ?? 'shared',
    beats: (arc.beats ?? []).map((beat) => ({
      summary: beat.summary,
      trigger: beat.trigger,
      status: beat.status,
      locked: beat.locked,
      ...(beat.revisionNote !== undefined ? { revisionNote: beat.revisionNote } : {}),
    })),
  };
}

function emptyDraft(): DraftArc {
  return {
    name: '',
    summary: '',
    characters: '',
    kind: 'plot',
    chaptersAway: '1',
    active: false,
    track: '',
    startsAfter: '',
    visibility: 'shared',
    beats: [],
  };
}

function emptyBeat(): DraftBeat {
  return { summary: '', trigger: '', status: 'pending', locked: false };
}

function serialize(rows: DraftArc[]): unknown {
  return rows.map((row) => {
    const parsedAway = Number.parseInt(row.chaptersAway, 10);
    const track = row.track.trim();
    const startsAfter = row.startsAfter.trim();
    const beats = row.beats
      .filter((beat) => beat.summary.trim().length > 0 && beat.trigger.trim().length > 0)
      .map((beat) => ({
        summary: beat.summary.trim(),
        trigger: beat.trigger.trim(),
        status: beat.status,
        locked: beat.locked,
        ...(beat.revisionNote !== undefined ? { revisionNote: beat.revisionNote } : {}),
      }));
    return {
      name: row.name.trim(),
      summary: row.summary.trim(),
      characters: row.characters
        .split(',')
        .map((entry) => entry.trim())
        .filter((entry) => entry.length > 0),
      kind: row.kind,
      chaptersAway: Number.isFinite(parsedAway) ? parsedAway : 0,
      ...(row.active ? { active: true } : {}),
      ...(track.length > 0 ? { track } : {}),
      ...(startsAfter.length > 0 ? { startsAfter } : {}),
      visibility: row.visibility,
      ...(beats.length > 0 ? { beats } : {}),
    };
  });
}

const BEAT_STATUS_LABEL: Record<Beat['status'], string> = {
  pending: 'Waiting',
  armed: 'Armed — may land next chapter',
  fired: 'Fired',
  void: 'Void',
};

/** Owner/GM editor for the story-trajectory arc plan. Pure client state; the
 * manual submit serializes the rows to JSON for `setArcPlanAction`. The AI panel
 * fills the same rows from a model draft — the GM still presses Save to keep it. */
export function ArcPlanEditor({ storyId, plan }: { storyId: string; plan: ArcPlan }) {
  const boundSave = setArcPlanAction.bind(null, storyId);
  const [state, action, pending] = useActionState<ArcPlanActionState, FormData>(
    boundSave,
    initialArcPlanState,
  );
  const [rows, setRows] = useState<DraftArc[]>(
    plan.length > 0 ? plan.map(toDraft) : [emptyDraft()],
  );
  const [aiLoaded, setAiLoaded] = useState(false);

  const boundDraft = draftArcPlanAction.bind(null, storyId);
  const [draftState, draftSubmit, draftPending] = useActionState<ArcPlanDraftActionState, FormData>(
    boundDraft,
    initialArcPlanDraftState,
  );
  const boundRevise = reviseArcPlanAction.bind(null, storyId);
  const [reviseState, reviseSubmit, revisePending] = useActionState<ArcPlanDraftActionState, FormData>(
    boundRevise,
    initialArcPlanDraftState,
  );

  // When either AI action returns a plan, load it into the editor rows unsaved.
  useEffect(() => {
    if (draftState.status === 'success' && draftState.plan !== undefined) {
      setRows(draftState.plan.length > 0 ? draftState.plan.map(toDraft) : [emptyDraft()]);
      setAiLoaded(true);
    }
  }, [draftState]);
  useEffect(() => {
    if (reviseState.status === 'success' && reviseState.plan !== undefined) {
      setRows(reviseState.plan.length > 0 ? reviseState.plan.map(toDraft) : [emptyDraft()]);
      setAiLoaded(true);
    }
  }, [reviseState]);

  function update(index: number, patch: Partial<DraftArc>) {
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }
  function toggleActive(index: number) {
    setRows((current) =>
      current.map((row, i) => (i === index ? { ...row, active: !row.active } : row)),
    );
  }
  function move(index: number, delta: number) {
    setRows((current) => {
      const next = [...current];
      const target = index + delta;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target]!, next[index]!];
      return next;
    });
  }
  function remove(index: number) {
    setRows((current) => (current.length <= 1 ? current : current.filter((_, i) => i !== index)));
  }
  function updateBeat(arcIndex: number, beatIndex: number, patch: Partial<DraftBeat>) {
    setRows((current) =>
      current.map((row, i) =>
        i === arcIndex
          ? { ...row, beats: row.beats.map((beat, j) => (j === beatIndex ? { ...beat, ...patch } : beat)) }
          : row,
      ),
    );
  }
  function addBeat(arcIndex: number) {
    setRows((current) =>
      current.map((row, i) => (i === arcIndex ? { ...row, beats: [...row.beats, emptyBeat()] } : row)),
    );
  }
  function removeBeat(arcIndex: number, beatIndex: number) {
    setRows((current) =>
      current.map((row, i) =>
        i === arcIndex ? { ...row, beats: row.beats.filter((_, j) => j !== beatIndex) } : row,
      ),
    );
  }
  function discardAiDraft() {
    setRows(plan.length > 0 ? plan.map(toDraft) : [emptyDraft()]);
    setAiLoaded(false);
  }

  const aiError = draftState.status === 'error' ? draftState.message : reviseState.status === 'error' ? reviseState.message : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Story direction — arc plan</CardTitle>
        <CardDescription>
          Where the story is building. Every arc you mark <strong>Active now</strong> — its summary and
          its main characters — is given to the narrator as context each turn, all of them at once:
          whole-story plot arcs and individual character arcs run in parallel. It is direction, not a
          script.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {/* AI draft / revise */}
        <div className="flex flex-col gap-3 rounded-md border bg-muted/20 p-3">
          <p className="text-sm font-medium">Draft with AI</p>
          <form action={draftSubmit} className="flex flex-col gap-2">
            <Textarea
              name="seed"
              rows={2}
              maxLength={1000}
              placeholder="Optional: a seed — e.g. “three arcs building to a village-wide tournament”. Leave blank for a fresh plan."
            />
            <div>
              <Button type="submit" size="sm" variant="outline" disabled={draftPending}>
                {draftPending ? 'Drafting…' : 'Draft with AI'}
              </Button>
            </div>
          </form>
          <form action={reviseSubmit} className="flex flex-col gap-2">
            <Input
              name="instruction"
              maxLength={1000}
              placeholder="Edit with AI — e.g. “add a downtime arc after the war and push the finale back two chapters”"
            />
            <div>
              <Button type="submit" size="sm" variant="outline" disabled={revisePending}>
                {revisePending ? 'Revising…' : 'Edit with AI'}
              </Button>
            </div>
          </form>
          {aiError !== null && <p className="text-sm text-destructive">{aiError}</p>}
        </div>

        {aiLoaded && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-primary/40 bg-primary/5 p-3 text-sm">
            <span>AI draft loaded — review the arcs, then press Save arc plan to keep it.</span>
            <Button type="button" size="sm" variant="ghost" onClick={discardAiDraft}>
              Discard
            </Button>
          </div>
        )}

        <form action={action} className="flex flex-col gap-4">
          {rows.map((row, index) => (
            <div key={index} className="flex flex-col gap-2 rounded-md border p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">Arc {index + 1}</span>
                <div className="flex items-center gap-1">
                  <Button type="button" size="sm" variant="ghost" onClick={() => move(index, -1)} disabled={index === 0}>
                    ↑
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => move(index, 1)}
                    disabled={index === rows.length - 1}
                  >
                    ↓
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => remove(index)}
                    disabled={rows.length <= 1}
                  >
                    Remove
                  </Button>
                </div>
              </div>

              <Input
                value={row.name}
                onChange={(event) => update(index, { name: event.target.value })}
                maxLength={120}
                placeholder="Arc name"
              />
              <Textarea
                value={row.summary}
                onChange={(event) => update(index, { summary: event.target.value })}
                rows={3}
                maxLength={2000}
                placeholder="One paragraph: where the story is heading in this arc"
              />
              <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                Main characters
                <Input
                  value={row.characters}
                  onChange={(event) => update(index, { characters: event.target.value })}
                  placeholder="The characters this arc centers on — comma-separated"
                  className="text-sm text-foreground"
                />
              </label>
              <div className="flex flex-wrap items-center gap-4 text-sm">
                <label className="flex items-center gap-2">
                  <span>Kind</span>
                  <select
                    value={row.kind}
                    onChange={(event) => update(index, { kind: event.target.value as ArcEntry['kind'] })}
                    className="h-9 rounded-md border bg-transparent px-2"
                  >
                    <option value="plot">Plot</option>
                    <option value="downtime">Downtime</option>
                  </select>
                </label>
                <label className="flex items-center gap-2">
                  <span>Track</span>
                  <Input
                    value={row.track}
                    onChange={(event) => update(index, { track: event.target.value })}
                    maxLength={60}
                    placeholder="main"
                    className="w-32"
                  />
                </label>
                <label className="flex items-center gap-2">
                  <span>~ chapters away</span>
                  <Input
                    type="number"
                    min={0}
                    max={999}
                    value={row.chaptersAway}
                    onChange={(event) => update(index, { chaptersAway: event.target.value })}
                    className="w-20"
                  />
                </label>
                <label className="flex items-center gap-2">
                  <span>Starts after</span>
                  <select
                    value={row.startsAfter}
                    onChange={(event) => update(index, { startsAfter: event.target.value })}
                    className="h-9 rounded-md border bg-transparent px-2"
                  >
                    <option value="">— none —</option>
                    {rows
                      .filter((other, i) => i !== index && other.name.trim().length > 0)
                      .map((other) => (
                        <option key={other.name} value={other.name.trim()}>
                          {other.name.trim()}
                        </option>
                      ))}
                  </select>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={row.active}
                    onChange={() => toggleActive(index)}
                  />
                  <span>Active now</span>
                </label>
                <label className="flex items-center gap-2">
                  <span>Visibility</span>
                  <select
                    value={row.visibility}
                    onChange={(event) =>
                      update(index, { visibility: event.target.value as DraftArc['visibility'] })
                    }
                    className="h-9 rounded-md border bg-transparent px-2"
                  >
                    <option value="shared">Shared</option>
                    <option value="gm_private">GM-private</option>
                  </select>
                </label>
              </div>

              {row.visibility === 'gm_private' && (
                <p className="text-xs text-muted-foreground">
                  GM-private: still drives the narrator, hidden from players and every player-facing
                  summary.
                </p>
              )}

              {/* Scheduled beats */}
              <div className="flex flex-col gap-2 rounded-md border border-dashed p-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-muted-foreground">
                    Scheduled beats ({row.beats.length})
                  </span>
                  <Button type="button" size="sm" variant="ghost" onClick={() => addBeat(index)}>
                    Add beat
                  </Button>
                </div>
                {row.beats.map((beat, beatIndex) => {
                  const editable = beat.status === 'pending';
                  return (
                    <div key={beatIndex} className="flex flex-col gap-1 rounded border p-2">
                      <div className="flex items-center justify-between gap-2">
                        <Badge
                          variant={
                            beat.status === 'armed'
                              ? 'default'
                              : beat.status === 'fired'
                                ? 'secondary'
                                : beat.status === 'void'
                                  ? 'destructive'
                                  : 'outline'
                          }
                        >
                          {BEAT_STATUS_LABEL[beat.status]}
                          {beat.locked ? ' · locked' : ''}
                        </Badge>
                        {editable && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => removeBeat(index, beatIndex)}
                          >
                            Remove
                          </Button>
                        )}
                      </div>
                      <Input
                        value={beat.summary}
                        onChange={(event) => updateBeat(index, beatIndex, { summary: event.target.value })}
                        disabled={!editable}
                        maxLength={2000}
                        placeholder="What the beat is — e.g. “Sammy's Mangekyō awakens”"
                      />
                      <Textarea
                        value={beat.trigger}
                        onChange={(event) => updateBeat(index, beatIndex, { trigger: event.target.value })}
                        disabled={!editable}
                        rows={2}
                        maxLength={1000}
                        placeholder="The narrative condition that fires it — e.g. “a cell NPC dies in a fight the PC could not reach”"
                      />
                      {beat.revisionNote !== undefined && beat.revisionNote.length > 0 && (
                        <p className="whitespace-pre-wrap text-xs text-muted-foreground">
                          {beat.revisionNote}
                        </p>
                      )}
                    </div>
                  );
                })}
                {row.beats.length === 0 && (
                  <p className="text-xs text-muted-foreground">
                    No scheduled beats. Add one to have the post-chapter check watch for its trigger.
                  </p>
                )}
              </div>
            </div>
          ))}

          <input type="hidden" name="plan" value={JSON.stringify(serialize(rows))} />

          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setRows((current) => [...current, emptyDraft()])}
            >
              Add an arc
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? 'Saving…' : 'Save arc plan'}
            </Button>
            {state.status === 'error' && <p className="text-sm text-destructive">{state.message}</p>}
            {state.status === 'success' && (
              <p className="text-sm text-muted-foreground">Arc plan saved.</p>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

/** Read-only arc plan for every member. */
export function ArcPlanView({ plan }: { plan: ArcPlan }) {
  const activeCount = plan.filter((arc) => arc.active === true).length;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Story direction</CardTitle>
        <CardDescription>Where the GM is building the story.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {plan.length === 0 ? (
          <p className="text-sm text-muted-foreground">The GM hasn't set a direction for this story yet.</p>
        ) : (
          plan.map((arc, index) => {
            const track = arc.track ?? 'main';
            return (
              <div
                key={index}
                className={`flex flex-col gap-1 rounded-md border p-3 ${
                  arc.active === true ? '' : 'opacity-60'
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{arc.name}</span>
                  {arc.active === true ? (
                    <Badge variant="default">active now</Badge>
                  ) : (
                    <Badge variant="outline">planned</Badge>
                  )}
                  <Badge variant={arc.kind === 'downtime' ? 'secondary' : 'default'}>{arc.kind}</Badge>
                  {track !== 'main' && <Badge variant="outline">track: {track}</Badge>}
                  {arc.active !== true && (
                    <span className="text-xs text-muted-foreground">
                      {arc.chaptersAway === 0
                        ? 'up next'
                        : `~${arc.chaptersAway} chapter${arc.chaptersAway === 1 ? '' : 's'} away`}
                    </span>
                  )}
                  {arc.startsAfter !== undefined && (
                    <span className="text-xs text-muted-foreground">after: {arc.startsAfter}</span>
                  )}
                </div>
                <p className="whitespace-pre-wrap text-sm">{arc.summary}</p>
                {arc.characters.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-xs text-muted-foreground">Main characters:</span>
                    {arc.characters.map((name) => (
                      <Badge key={name} variant="outline">
                        {name}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
        {activeCount > 1 && (
          <p className="text-xs text-muted-foreground">
            {activeCount} arcs are running in parallel — the narrator weighs all of them each turn.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

interface ArmedBeatRef {
  arcName: string;
  beatIndex: number;
  summary: string;
  trigger: string;
  revisionNote?: string;
}

/** Every `armed` beat across the plan, flattened. */
function armedBeatsOf(plan: ArcPlan): ArmedBeatRef[] {
  const out: ArmedBeatRef[] = [];
  for (const arc of plan) {
    (arc.beats ?? []).forEach((beat, beatIndex) => {
      if (beat.status === 'armed') {
        out.push({
          arcName: arc.name,
          beatIndex,
          summary: beat.summary,
          trigger: beat.trigger,
          ...(beat.revisionNote !== undefined ? { revisionNote: beat.revisionNote } : {}),
        });
      }
    });
  }
  return out;
}

/**
 * Owner/GM panel: beats the post-publish check has armed, awaiting a decision.
 * Confirm one as fired (optionally locking it so a later AI revision keeps it
 * verbatim), or void it if the plan has moved on.
 */
export function ArmedBeatsPanel({ storyId, plan }: { storyId: string; plan: ArcPlan }) {
  const armed = armedBeatsOf(plan);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (armed.length === 0) {
    return null;
  }

  async function run(
    key: string,
    fn: () => Promise<ArcPlanActionState>,
  ) {
    setBusy(key);
    setError(null);
    const result = await fn();
    setBusy(null);
    if (result.status === 'error') {
      setError(result.message ?? 'Something went wrong.');
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Beats armed by the last chapter</CardTitle>
        <CardDescription>
          The post-chapter check judged these triggers met. Confirm the ones that genuinely landed —
          the narrator is already treating them as imminent — or void the ones that did not.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {armed.map((beat) => {
          const key = `${beat.arcName}#${beat.beatIndex}`;
          return (
            <div key={key} className="flex flex-col gap-2 rounded-md border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="default">armed</Badge>
                <span className="text-sm font-medium">{beat.summary}</span>
                <span className="text-xs text-muted-foreground">in “{beat.arcName}”</span>
              </div>
              <p className="text-xs text-muted-foreground">Trigger: {beat.trigger}</p>
              {beat.revisionNote !== undefined && beat.revisionNote.length > 0 && (
                <p className="whitespace-pre-wrap text-xs text-muted-foreground">{beat.revisionNote}</p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={busy !== null}
                  onClick={() =>
                    run(key, () => fireBeatAction(storyId, beat.arcName, beat.beatIndex, true))
                  }
                >
                  {busy === key ? 'Saving…' : 'Confirm fired (lock)'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy !== null}
                  onClick={() =>
                    run(key, () => fireBeatAction(storyId, beat.arcName, beat.beatIndex, false))
                  }
                >
                  Confirm fired
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={busy !== null}
                  onClick={() =>
                    run(key, () =>
                      voidBeatAction(storyId, beat.arcName, beat.beatIndex, 'Did not actually land.'),
                    )
                  }
                >
                  Void
                </Button>
              </div>
            </div>
          );
        })}
        {error !== null && <p className="text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
  );
}
