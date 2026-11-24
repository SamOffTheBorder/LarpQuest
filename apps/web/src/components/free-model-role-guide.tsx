import { filterExperimentalModelOptions } from '@/lib/ai/roles';
import type { FreeModel } from '@/lib/ai/openrouter-models';
import { isLikelyUncensoredModel } from '@/lib/ai/model-labels';

function suggestedOpenRouterTasks(modelId: string): string {
  const id = modelId.toLowerCase();

  if (id.includes('content-safety')) return 'Moderator only — safety classification.';
  if (id.includes('code')) return 'Not recommended for story prose; reserve for technical experimentation.';
  if (/(?:ultra|super|31b|26b|n2\.5-pro|laguna-s-)/.test(id)) {
    return 'Premise, narrator, arc planner, and World Advisor — larger creative/reasoning work.';
  }
  if (/(?:flash|lightning|mini|small|nano|xs|2\.6b|note)/.test(id)) {
    return 'Validator, extractor, summarizer, moderator, gatekeeper, and beat checker — short structured work.';
  }
  return 'Premise, narration, validation, and extraction — general-purpose fallback.';
}

export function FreeModelRoleGuide({ freeModels = [] }: { freeModels?: readonly FreeModel[] }) {
  freeModels = filterExperimentalModelOptions(freeModels);
  return (
    <section className="rounded-md border border-border bg-muted/20 p-3">
      <h3 className="text-sm font-semibold">Free model guide</h3>
      <p className="mt-1 text-xs text-muted-foreground">
        The all-local preset uses only models installed on this computer. They require Ollama to be
        running, but never send these text-generation requests to OpenRouter.
      </p>
      <dl className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
        <div>
          <dt className="font-medium">Qwen3 14B — creative and continuity writing</dt>
          <dd className="mt-0.5 text-muted-foreground">
            Premise, narrator, extractor, and summarizer. Best for the story pitch, chapter prose,
            tracked changes, and recaps.
          </dd>
        </div>
        <div>
          <dt className="font-medium">Dolphin3 8B — structured decisions</dt>
          <dd className="mt-0.5 text-muted-foreground">
            Researcher, arc planner, beat checker, validator, gatekeeper, and moderator. Best when
            Story Forge needs valid JSON, rulings, or classifications.
          </dd>
        </div>
        <div>
          <dt className="font-medium">Mature mode</dt>
          <dd className="mt-0.5 text-muted-foreground">
            Mature mode permits explicit sexual content and graphic violence where the story calls
            for it. It does not override a hosted provider&apos;s safety policy. For the most reliable
            local mature workflow, use the tagged <code>abliterated</code> Ollama models: Qwen3 14B
            for detailed prose and Dolphin3 8B for structured story decisions.
          </dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="font-medium">Free OpenRouter models — optional hosted alternative</dt>
          <dd className="mt-0.5 text-muted-foreground">
            The dropdown lists only models advertised as zero-priced by OpenRouter. Availability can
            still change, so use a local model for a no-credit workflow.
          </dd>
        </div>
      </dl>
      {freeModels.length > 0 && (
        <details className="mt-3 rounded-md border border-border/70 p-2">
          <summary className="cursor-pointer text-xs font-medium">
            Free OpenRouter task map ({freeModels.length} currently listed)
          </summary>
          <ul className="mt-2 flex flex-col gap-2 text-xs">
            {freeModels.map((model) => (
              <li key={model.id}>
                <code className="break-all font-medium">
                  {model.name}{isLikelyUncensoredModel(model.id) ? ' (uncensored)' : ''}
                </code>
                <p className="text-muted-foreground">Best for: {suggestedOpenRouterTasks(model.id)}</p>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
