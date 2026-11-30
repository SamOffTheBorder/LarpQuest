'use client';

import { useActionState, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import {
  updateModelOverridesAction,
  applyAllFreeOpenRouterProfileAction,
  applyPerformanceProfileAction,
  applyLocalModelProfileAction,
  applyClaudeSubscriptionProfileAction,
  resetModelDefaultsAction,
  type SettingsActionState,
} from '@/app/stories/[storyId]/settings-actions';
import { RoleModelPicker } from '@/app/stories/[storyId]/role-model-picker';
import { AdvancedRoleDetails, NewPassSelects } from '@/app/stories/[storyId]/model-settings-advanced';
import { TierModelPicker } from '@/app/stories/[storyId]/tier-model-picker';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FreeModelRoleGuide } from '@/components/free-model-role-guide';
import type { FreeModel } from '@/lib/ai/openrouter-models';
import type { LocalModel } from '@/lib/ai/ollama-models';
import type { ModelConfig } from '@/lib/ai/roles';
import { CONFIGURABLE_TEXT_ROLES, MODEL_TIER_ROLES, CLAUDE_CODE_MODELS, CLAUDE_CODE_EFFORTS, reconcileModelFormState, resolveInheritedModel, type ModelTier } from '@/lib/ai/roles';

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
  voice_caster: 'Voice caster',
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
  claudeUnavailableStep,
}: {
  storyId: string;
  modelConfig: ModelConfig;
  freeModels: FreeModel[];
  /** Models installed on the local Ollama server; empty if it isn't running. */
  localModels: LocalModel[];
  claudeUnavailableStep?: string | undefined;
}) {
  const [open, setOpen] = useState(false);
  const [claudeModel, setClaudeModel] = useState('');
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
  const [claudeState, claudeAction, claudePending] = useActionState(applyClaudeSubscriptionProfileAction.bind(null, storyId), initialState);

  useEffect(() => { if (claudeState.status === 'success') router.refresh(); }, [claudeState.status, router]);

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
        <div className="mb-5 flex flex-col gap-3 rounded-md border border-border bg-muted/30 p-3">
          <div>
            <h3 className="text-sm font-semibold">Quick presets</h3>
            <p className="text-xs text-muted-foreground">
              Each preset rewrites this story&apos;s model choices in one step. You can still adjust any tier or role below afterwards.
            </p>
          </div>
          <form action={profileAction} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="profile" value="fast-free" />
            <Button type="submit" variant="outline" disabled={profilePending}>
              {profilePending ? 'Applying…' : 'Use fast / free pipeline'}
            </Button>
            <span className="text-xs text-muted-foreground">Free OpenRouter model for narration; local Ollama for checks and bookkeeping, falling back to the free hosted model if Ollama is off.</span>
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
            <span className="text-xs text-muted-foreground">Every text role runs on a zero-priced OpenRouter model. No charge, but rate limits apply.</span>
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
            <span className="text-xs text-muted-foreground">Every text role runs on your Ollama server. No key needed; answers only while Ollama is running.</span>
            {localProfileState.message && (
              <span className={localProfileState.status === 'error' ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}>
                {localProfileState.message}
              </span>
            )}
          </form>
          <form action={claudeAction} className="flex flex-wrap items-center gap-2">
            <label className="text-sm">Model <select name="model" value={claudeModel} onChange={(event) => setClaudeModel(event.target.value)} className="rounded-md border p-1"><option value="">Recommended mix</option>{CLAUDE_CODE_MODELS.map((model) => <option key={model.id} value={model.id}>{model.label}</option>)}</select></label>
            <label className="text-sm">Effort <select name="effort" disabled={!claudeModel} className="rounded-md border p-1"><option value="">Default</option>{CLAUDE_CODE_EFFORTS.map((effort) => <option key={effort} value={effort}>{effort}</option>)}</select></label>
            <Button type="submit" variant="outline" disabled={claudePending}>{claudePending ? 'Applying…' : 'Use my Claude subscription for everything'}</Button>
            {claudeState.message && <span className={claudeState.status === 'error' ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}>{claudeState.message}</span>}
            <p className="w-full text-xs text-muted-foreground">Every text role runs on your Claude subscription (paid by usage limit, not per call). Install and sign in to the Claude Code program on this computer, and start StoryForge with the launcher.</p>
            {claudeUnavailableStep && <p role="alert" className="w-full text-xs text-destructive">{claudeUnavailableStep}</p>}
          </form>
          <form action={resetAction} className="flex flex-wrap items-center gap-2">
            <Button type="submit" variant="ghost" disabled={resetPending}>
              {resetPending ? 'Resetting…' : 'Reset to StoryForge defaults'}
            </Button>
            <span className="text-xs text-muted-foreground">Clears every override and returns to the built-in defaults.</span>
            {resetState.message && (
              <span className={resetState.status === 'error' ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}>
                {resetState.message}
              </span>
            )}
          </form>
        </div>
        <form action={action} className="flex flex-col gap-3">
          <p className="text-xs text-muted-foreground">
            Roles are grouped by tier. A tier choice applies to every role in it; a role choice below it overrides the tier for that role only.
          </p>
          <div className="flex flex-col gap-4">
            {(Object.keys(MODEL_TIER_ROLES) as ModelTier[]).map((tier) => (
              <section key={tier} className="flex flex-col gap-3 rounded-md border border-border p-3" aria-label={`${tier} tier`}>
                <div>
                  <TierModelPicker key={`${tier}:${modelConfig.tiers?.[tier] ?? ''}`} tier={tier} name={`tier.${tier}`} config={{ ...modelConfig, tiers }} explicit={explicit} freeModels={freeModels} localModels={localModels}
                    onValueChange={(value) => setFormState((previous) => ({ ...previous, tiers: { ...previous.tiers, [tier]: value || undefined } }))} />
                  <button type="submit" name="clearTierOverrides" value={tier} className="text-xs underline">Clear {tier} role overrides and save</button>
                </div>
                <AdvancedRoleDetails tier={tier} explicit={explicit} saved={modelConfig}>
                  {(MODEL_TIER_ROLES[tier] as readonly string[]).map((role) => {
                    const r = role as (typeof CONFIGURABLE_TEXT_ROLES)[number] | 'premise' | 'illustrator';
                    return (
                      <RoleModelPicker
                        key={`${r}:${modelConfig[r] ?? ''}`}
                        role={r}
                        label={ROLE_LABELS[r as keyof typeof ROLE_LABELS] ?? r}
                        current={modelConfig[r]}
                        effectiveModel={resolveInheritedModel(r, { ...modelConfig, [r]: undefined, tiers })}
                        freeModels={r === 'illustrator' ? [] : freeModels}
                        localModels={r === 'illustrator' ? [] : localModels}
                        onValueChange={(value) => setFormState((previous) => ({ ...previous, explicit: { ...previous.explicit, [r]: value || undefined } }))}
                      />
                    );
                  })}
                </AdvancedRoleDetails>
              </section>
            ))}
          </div>
          <div className="flex flex-col gap-3 rounded-md border border-border p-3">
            <h3 className="text-sm font-semibold">Pass options</h3>
            <label className="flex flex-col gap-1 text-sm">
              Gatekeeper batch mode
              <select name="gatekeeperPass" defaultValue={modelConfig.passes?.gatekeeper ?? 'per_action'} className="rounded-md border p-2">
                <option value="per_action">Off — rule on each action separately</option>
                <option value="batch">On — rule on up to 8 actions together</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Validator answers
              <select name="validatorPass" defaultValue={modelConfig.passes?.validator ?? 'standard'} className="rounded-md border p-2">
                <option value="standard">Standard</option>
                <option value="compact">Compact (closed IDs and reason codes)</option>
              </select>
            </label>
            <NewPassSelects config={modelConfig} />
          </div>
          <p className="text-xs text-muted-foreground">
            Pick a free OpenRouter model, a model running locally on your Ollama server, or choose{' '}
            <span className="font-medium">Custom…</span> to enter any model id (e.g.{' '}
            <code>anthropic/claude-sonnet-4.5</code>). When you are the GM, the story also uses your
            OpenRouter key from account settings — local models need no key. A local model only
            answers while your machine and Ollama are running.
          </p>
          <FreeModelRoleGuide freeModels={freeModels} />
          {state.message && (
            <p role={state.status === 'error' ? 'alert' : 'status'} className={state.status === 'error' ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}>{state.message}</p>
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
