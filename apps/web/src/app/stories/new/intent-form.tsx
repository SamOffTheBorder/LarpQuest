'use client';

import { useActionState, useState } from 'react';

import {
  createStoryAction,
  generatePremiseAction,
  type CreateStoryState,
} from '@/app/stories/new/actions';
import { startGuidedWorldAction, type GuidedState } from '@/app/stories/new/guided-actions';
import { PremiseModelGrid } from '@/app/stories/new/premise-model-grid';
import type { FreeModel } from '@/lib/ai/openrouter-models';
import type { LocalModel } from '@/lib/ai/ollama-models';
import type { SubscriptionChoice } from '@/lib/ai/roles';

type InitialPreset = { modelPreset: 'local' | 'hosted' | 'claude'; subscriptionChoice?: SubscriptionChoice }; 
import { CONTENT_RATINGS } from '@/lib/engine/content-ratings';
import { CHAPTER_FORMATS } from '@/lib/engine/chapter-formats';
import { MAX_CAST_SIZE, MIN_CAST_SIZE } from '@/lib/engine/premise-schema';
import { Button } from '@/components/ui/button';
import { GenerationProgress } from '@/components/generation-progress';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

/**
 * Story creation, step one: what kind of story does the GM want?
 *
 * Every field here is open text or a number. There is deliberately no genre
 * or media-type picker — the guidance comes from what each field asks and its
 * placeholder, not from a menu of answers, so no genre token ever reaches the
 * engine (CLAUDE.md constraint #1). The universe control IS a picker, but its
 * options are universe records the GM may pin, not categories — nothing
 * branches on which one is chosen.
 *
 * Two submit paths share the form: generate a premise, or skip straight to a
 * blank story. Skipping needs a title, so it reveals one rather than
 * inventing something from the pitch.
 */

const initialState: CreateStoryState = { status: 'idle' };

export interface PinnableUniverseOption {
  id: string;
  name: string;
}

const FREEFORM_UNIVERSE = '';

const RATING_LABELS: Record<(typeof CONTENT_RATINGS)[number], string> = {
  everyone: 'Everyone',
  teen: 'Teen',
  mature: 'Mature',
};

const CHAPTER_FORMAT_LABELS: Record<(typeof CHAPTER_FORMATS)[number], string> = {
  standard: 'Standard — flexible prose',
  campaign: 'Campaign — choices, checks, status, and options',
};

/**
 * The universe picker. Options are universe records the GM may pin, plus a
 * "Freeform" default — never a genre or media-type menu (CLAUDE.md #1).
 */
function UniverseField({
  id,
  universes,
}: {
  id: string;
  universes: PinnableUniverseOption[];
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        Universe
      </label>
      <Select name="universeId" defaultValue={FREEFORM_UNIVERSE}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={FREEFORM_UNIVERSE}>Freeform — no universe</SelectItem>
          {universes.map((universe) => (
            <SelectItem key={universe.id} value={universe.id}>
              {universe.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-xs text-muted-foreground">
        Pins this story to that universe&apos;s schema and progression model, and writes the premise
        to sit inside its canon.
      </p>
    </div>
  );
}

/**
 * The model section, shared by the premise and skip paths. A base preset plus
 * a per-role override grid — the same surface a story's Model Settings gives,
 * available before the story exists. On the premise path the `premise` role's
 * pick writes the premise immediately; on both paths every pick seeds the
 * created story's `model_config`.
 */
function ModelSection({
  freeModels,
  localModels,
  preset,
  onPresetChange,
}: {
  freeModels: FreeModel[];
  localModels: LocalModel[];
  preset: InitialPreset;
  onPresetChange: (preset: InitialPreset) => void;
}) {
  return (
    <details className="rounded-md border border-border p-3">
      <summary className="cursor-pointer text-sm font-medium">Model settings</summary>
      <div className="mt-3">
        <PremiseModelGrid freeModels={freeModels} localModels={localModels} preset={preset} onPresetChange={onPresetChange} />
      </div>
    </details>
  );
}

export function IntentForm({
  universes = [],
  freeModels = [],
  localModels = [],
  initialPreset,
}: {
  universes?: PinnableUniverseOption[];
  freeModels?: FreeModel[];
  localModels?: LocalModel[];
  initialPreset?: InitialPreset | undefined;
}) {
  const [state, action, pending] = useActionState(generatePremiseAction, initialState);
  const [skipState, skipAction, skipPending] = useActionState(createStoryAction, initialState);
  const [guidedState, guidedAction, guidedPending] = useActionState(
    startGuidedWorldAction,
    { status: 'idle' } as GuidedState,
  );
  const [showMore, setShowMore] = useState(false);
  const [selection, setSelection] = useState<{ preset: InitialPreset; changed: boolean }>({ preset: initialPreset ?? { modelPreset: 'local' }, changed: false });
  const preset = selection.preset;
  const setPreset = (next: InitialPreset) => setSelection({ preset: next, changed: true });
  const [skipping, setSkipping] = useState(false);

  if (skipping) {
    return (
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle>Start a blank story</CardTitle>
          <CardDescription>
            No premise, no cast — just an empty story you fill in yourself.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={skipAction} className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="title" className="text-sm font-medium">
                Title
              </label>
              <Input
                id="title"
                name="title"
                placeholder="The Sunken Archive"
                required
                maxLength={200}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="skipContentRating" className="text-sm font-medium">
                Content rating
              </label>
              <Select name="contentRating" defaultValue="teen">
                <SelectTrigger id="skipContentRating" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CONTENT_RATINGS.map((rating) => (
                    <SelectItem key={rating} value={rating}>
                      {RATING_LABELS[rating]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <UniverseField id="skipUniverseId" universes={universes} />

            <div className="flex flex-col gap-1.5">
              <label htmlFor="skipChapterFormat" className="text-sm font-medium">
                Chapter format
              </label>
              <Select name="chapterFormat" defaultValue="standard">
                <SelectTrigger id="skipChapterFormat" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CHAPTER_FORMATS.map((format) => (
                    <SelectItem key={format} value={format}>
                      {CHAPTER_FORMAT_LABELS[format]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <ModelSection freeModels={freeModels} localModels={localModels} preset={preset} onPresetChange={setPreset} />

            {skipState.status === 'error' && (
              <p className="text-sm text-destructive">{skipState.message}</p>
            )}

            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={skipPending}>
                {skipPending ? 'Creating…' : 'Create story'}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setSkipping(false)}>
                Back
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="w-full max-w-lg">
      <CardHeader>
        <CardTitle>Start a new story</CardTitle>
        <CardDescription>
          Describe what you want and we&apos;ll draft a premise — a setting, an opening
          situation, and a starting cast. You keep what works and re-roll what doesn&apos;t.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={action} className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="pitch" className="text-sm font-medium">
              What kind of story do you want?
            </label>
            <Textarea
              id="pitch"
              name="pitch"
              rows={4}
              maxLength={2000}
              placeholder="A heist that goes wrong in the first ninety seconds. Morally grey crew, nobody's a hero."
            />
            <p className="text-xs text-muted-foreground">
              Anything goes — a mood, a premise, a single image. The more specific you are,
              the less generic the result.
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="contentRating" className="text-sm font-medium">
              Content rating
            </label>
            <Select name="contentRating" defaultValue="teen">
              <SelectTrigger id="contentRating" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CONTENT_RATINGS.map((rating) => (
                  <SelectItem key={rating} value={rating}>
                    {RATING_LABELS[rating]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="chapterFormat" className="text-sm font-medium">
              Chapter format
            </label>
            <Select name="chapterFormat" defaultValue="standard">
              <SelectTrigger id="chapterFormat" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CHAPTER_FORMATS.map((format) => (
                  <SelectItem key={format} value={format}>
                    {CHAPTER_FORMAT_LABELS[format]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Campaign format requires player choices, Reality Checks, per-character
              scenes, a status table, and grounded next-step options in every chapter.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowMore((open) => !open)}
            className="self-start text-sm font-medium text-muted-foreground hover:text-foreground"
            aria-expanded={showMore}
          >
            {showMore ? '▾' : '▸'} More options
          </button>

          {!showMore && (initialPreset || selection.changed) && <>
            <input type="hidden" name="modelPreset" value={preset.modelPreset} />
            {preset.modelPreset === 'local' && <input type="hidden" name="useLocalModelPreset" value="on" />}
            {preset.modelPreset === 'claude' && <>
              <input type="hidden" name="subscriptionPreset" value="on" />
              <input type="hidden" name="subscriptionModel" value={preset.subscriptionChoice?.model ?? ''} />
              <input type="hidden" name="subscriptionEffort" value={preset.subscriptionChoice?.effort ?? ''} />
            </>}
          </>}
          {showMore && (initialPreset || selection.changed) && <input type="hidden" name="modelPreset" value={preset.modelPreset} />}
          {showMore && (
            <div className="flex flex-col gap-3 border-l pl-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="settingSketch" className="text-sm font-medium">
                  Setting
                </label>
                <Textarea
                  id="settingSketch"
                  name="settingSketch"
                  rows={2}
                  maxLength={1000}
                  placeholder="A vertical city in perpetual rain, built on the bones of an older one."
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="toneNotes" className="text-sm font-medium">
                  Tone
                </label>
                <Textarea
                  id="toneNotes"
                  name="toneNotes"
                  rows={2}
                  maxLength={1000}
                  placeholder="Wry and tense. Never grim for its own sake."
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="mustInclude" className="text-sm font-medium">
                  Must include
                </label>
                <Textarea
                  id="mustInclude"
                  name="mustInclude"
                  rows={2}
                  maxLength={1000}
                  placeholder="A getaway that fails. A debt nobody talks about."
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="mustAvoid" className="text-sm font-medium">
                  Must avoid
                </label>
                <Textarea
                  id="mustAvoid"
                  name="mustAvoid"
                  rows={2}
                  maxLength={1000}
                  placeholder="Chosen-one framing. Prophecies."
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="castSize" className="text-sm font-medium">
                  Starting cast size
                </label>
                <Input
                  id="castSize"
                  name="castSize"
                  type="number"
                  min={MIN_CAST_SIZE}
                  max={MAX_CAST_SIZE}
                  defaultValue={3}
                  className="w-24"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="sourceText" className="text-sm font-medium">
                  Source material (optional)
                </label>
                <Textarea
                  id="sourceText"
                  name="sourceText"
                  rows={3}
                  maxLength={50000}
                  placeholder="Paste a wiki page, episode summaries, or your own notes. Only used by &quot;Build the world&quot; — it makes the canon far more accurate than working from the title alone."
                />
                <p className="text-xs text-muted-foreground">
                  Leave this blank and the world is researched from its name alone, which works well for
                  well-known settings.
                </p>
              </div>

              <UniverseField id="universeId" universes={universes} />

              <ModelSection freeModels={freeModels} localModels={localModels} preset={preset} onPresetChange={setPreset} />
            </div>
          )}

          {state.status === 'error' && (
            <p className="text-sm text-destructive">{state.message}</p>
          )}

          {guidedState.status === 'error' && (
            <p className="text-sm text-destructive">{guidedState.message}</p>
          )}

          {pending && <GenerationProgress label="Writing and validating your premise…" />}
          {guidedPending && <GenerationProgress label="Working out which world this is…" />}

          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" formAction={guidedAction} disabled={pending || guidedPending}>
              {guidedPending ? 'Setting up…' : 'Build the world, then the story'}
            </Button>
            <Button type="submit" variant="outline" disabled={pending || guidedPending}>
              {pending ? 'Writing a premise…' : 'Just write a premise'}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setSkipping(true)}>
              Skip and start blank
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            <strong>Build the world</strong> researches the setting your pitch names — its rules, factions, and
            what characters track — then writes the premise inside it. Takes a few minutes.{' '}
            <strong>Just write a premise</strong> skips straight to the story and invents the world as it goes.
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
