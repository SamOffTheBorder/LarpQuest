import { IntentForm } from '@/app/stories/new/intent-form';
import { requireUser } from '@/lib/auth';
import { listFreeModels } from '@/lib/ai/openrouter-models';
import { listLocalModels } from '@/lib/ai/ollama-models';
import type { FreeModel } from '@/lib/ai/openrouter-models';
import type { LocalModel } from '@/lib/ai/ollama-models';
import { listPinnableUniverses } from '@/lib/engine/universes';

export default async function NewStoryPage() {
  await requireUser();

  // A data list for the universe picker — owned + public universes that have a
  // published version. Never a genre/media-type menu (CLAUDE.md constraint #1).
  let universes: { id: string; name: string }[] = [];
  try {
    universes = await listPinnableUniverses();
  } catch {
    // A picker with only "Freeform" is a fine fallback — story creation must
    // not depend on the universe list loading.
    universes = [];
  }

  // The same two lists that feed a story's Model Settings grid. Each helper
  // already returns a small hardcoded fallback on failure, so a transient
  // outage never blocks the creation screen.
  let freeModels: FreeModel[] = [];
  let localModels: LocalModel[] = [];
  try {
    [freeModels, localModels] = await Promise.all([listFreeModels(), listLocalModels()]);
  } catch {
    freeModels = [];
    localModels = [];
  }

  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <IntentForm universes={universes} freeModels={freeModels} localModels={localModels} />
    </main>
  );
}
