'use client';

import { useActionState, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import {
  updateModelOverridesAction,
  applyAllFreeOpenRouterProfileAction,
  applyPerformanceProfileAction,
  applyLocalModelProfileAction,
  resetModelDefaultsAction,
  type SettingsActionState,
} from '@/app/stories/[storyId]/settings-actions';
import { RoleModelPicker } from '@/app/stories/[storyId]/role-model-picker';
import { TierModelPicker } from '@/app/stories/[storyId]/tier-model-picker';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FreeModelRoleGuide } from '@/components/free-model-role-guide';
import type { FreeModel } from '@/lib/ai/openrouter-models';
import type { LocalModel } from '@/lib/ai/ollama-models';
import type { ModelConfig } from '@/lib/ai/roles';
import { CONFIGURABLE_TEXT_ROLES, MODEL_TIER_ROLES, reconcileModelFormState, resolveInheritedModel, type ModelTier } from '@/lib/ai/roles';

const initialState: SettingsActionState = { status: 'idle' };

const ROLE_LABELS: Record<(typeof CONFIGURABLE_TEXT_ROLES)[number], string> = {
  researcher: 'Researcher',
  arc_planner: 'Arc planner',
  beat_checker: 'Beat checker',
  character_designer: 'Character designer',
  world_builder: 'World builder',
  narrator: 'Narrator',
  validator: 'Validator',
  extractor: 'Extractor',
  summarizer: 'Summarizer',
  gatekeeper: 'Gatekeeper',
  moderator: 'Moderator',
};

/**
 * Lets the story owner or GM override which model runs each text role for this
 * story — e.g. to run the whole story on free OpenRouter models. Every field
 * is optional; "Project default" means the built-in default for that role.
 */
export function ModelSettings({
  storyId,
  modelConfig,
  freeModels,
  localModels,
}: {
  storyId: string;
  modelConfig: ModelConfig;
  freeModels: FreeModel[];
  /** Models installed on the local Ollama server; empty if it isn't running. */
  localModels: LocalModel[];
}) {
  const [open, setOpen] = useState(false);
  const [formState, setFormState] = useState(() => ({ committed: modelConfig, explicit: modelConfig, tiers: modelConfig.tiers ?? {} }));
  const currentForm = reconcileModelFormState(formState, modelConfig);
  if (currentForm !== formState) setFormState(currentForm);
  const { tiers, explicit } = currentForm;
  const router = useRouter();
  const boundAction = updateModelOverridesAction.bind(null, storyId);
  const [state, action, pending] = useActionState(boundAction, initialState);
  const boundProfileAction = applyPerformanceProfileAction.bind(null, storyId);
  const [profileState, profileAction, profilePending] = useActionState(boundProfileAction, initialState);
  const boundAllFreeProfileAction = applyAllFreeOpenRouterProfileAction.bind(null, storyId);
  const [allFreeProfileState, allFreeProfileAction, allFreeProfilePending] = useActionState(
    boundAllFreeProfileAction,
    initialState,
  );
  const boundLocalProfileAction = applyLocalModelProfileAction.bind(null, storyId);
  const [localProfileState, localProfileAction, localProfilePending] = useActionState(
    boundLocalProfileAction,
    initialState,
  );
  const boundResetAction = resetModelDefaultsAction.bind(null, storyId);
  const [resetState, resetAction, resetPending] = useActionState(boundResetAction, initialState);

  useEffect(() => {
    if (profileState.status === 'success') router.refresh();
  }, [profileState.status, router]);

  useEffect(() => {
    if (allFreeProfileState.status === 'success') router.refresh();
  }, [allFreeProfileState.status, router]);

  useEffect(() => {
    if (localProfileState.status === 'success') router.refresh();
  }, [localProfileState.status, router]);

  useEffect(() => {
    if (resetState.status === 'success') router.refresh();
  }, [resetState.status, router]);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="self-start text-xs text-muted-foreground underline"
      >
        Model settings
      </button>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Model overrides</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="mb-5 flex flex-col gap-2 rounded-md border border-border bg-muted/30 p-3">
          <div>
            <h3 className="text-sm font-semibold">Quick performance profile</h3>
            <p className="text-xs text-muted-foreground">
              Uses a free OpenRouter model for streamed narration and prefers local Ollama models
              for validation, extraction, summaries, and other bookkeeping. If Ollama is not
              running, those checks use the free hosted model instead.
            </p>
          </div>
          <form action={profileAction} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="profile" value="fast-free" />
            <Button type="submit" variant="outline" disabled={profilePending}>
              {profilePending ? 'Applying…' : 'Use fast / free pipeline'}
            </Button>
            {profileState.message && (
              <span className={profileState.status === 'error' ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}>
                {profileState.message}
              </span>
            )}
          </form>
          <form action={allFreeProfileAction} className="flex flex-wrap items-center gap-2">
            <Button type="submit" variant="outline" disabled={allFreeProfilePending}>
              {allFreeProfilePending ? 'Applying...' : 'Use all free OpenRouter models'}
            </Button>
            {allFreeProfileState.message && (
              <span className={allFreeProfileState.status === 'error' ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}>
                {allFreeProfileState.message}
              </span>
            )}
          </form>
          <form action={localProfileAction} className="flex flex-wrap items-center gap-2">
            <Button type="submit" variant="outline" disabled={localProfilePending}>
              {localProfilePending ? 'Applying…' : 'Use all-local / no OpenRouter'}
            </Button>
            {localProfileState.message && (
              <span className={localProfileState.status === 'error' ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}>
                {localProfileState.message}
              </span>
            )}
          </form>
          <form action={resetAction} className="flex flex-wrap items-center gap-2">
            <Button type="submit" variant="ghost" disabled={resetPending}>
              {resetPending ? 'Resetting…' : 'Reset to StoryForge defaults'}
            </Button>
            {resetState.message && (
              <span className={resetState.status === 'error' ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}>
                {resetState.message}
              </span>
            )}
          </form>
        </div>
        <form action={action} className="flex flex-col gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            {(Object.keys(MODEL_TIER_ROLES) as ModelTier[]).map((tier) => (
              <div key={tier}>
                <TierModelPicker key={`${tier}:${modelConfig.tiers?.[tier] ?? ''}`} tier={tier} name={`tier.${tier}`} config={{ ...modelConfig, tiers }} explicit={explicit} freeModels={freeModels} localModels={localModels}
                  onValueChange={(value) => setFormState((previous) => ({ ...previous, tiers: { ...previous.tiers, [tier]: value || undefined } }))} />
                <button type="submit" name="clearTierOverrides" value={tier} className="text-xs underline">Clear {tier} role overrides and save</button>
              </div>
            ))}
          </div>
          <details>
          <summary>Advanced role overrides</summary>
          <div className="grid gap-3 sm:grid-cols-2">
            {([...CONFIGURABLE_TEXT_ROLES, 'premise', 'illustrator'] as const).map((role) => (
              <RoleModelPicker
                key={`${role}:${modelConfig[role] ?? ''}`}
                role={role}
                label={ROLE_LABELS[role as keyof typeof ROLE_LABELS] ?? role}
                current={modelConfig[role]}
                effectiveModel={resolveInheritedModel(role, { ...modelConfig, [role]: undefined, tiers })}
                freeModels={role === 'illustrator' ? [] : freeModels}
                localModels={role === 'illustrator' ? [] : localModels}
                onValueChange={(value) => setFormState((previous) => ({ ...previous, explicit: { ...previous.explicit, [role]: value || undefined } }))}
              />
            ))}
          </div>
          </details>
          <p className="text-xs text-muted-foreground">
            Pick a free OpenRouter model, a model running locally on your Ollama server, or choose{' '}
            <span className="font-medium">Custom…</span> to enter any model id (e.g.{' '}
            <code>anthropic/claude-sonnet-4.5</code>). When you are the GM, the story also uses your
            OpenRouter key from account settings — local models need no key. A local model only
            answers while your machine and Ollama are running.
          </p>
          <FreeModelRoleGuide freeModels={freeModels} />
          {state.status === 'error' && (
            <p className="text-sm text-destructive">{state.message}</p>
          )}
          <div className="flex gap-2">
            <Button type="submit" disabled={pending}>
              {pending ? 'Saving…' : 'Save'}
            </Button>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Close
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
