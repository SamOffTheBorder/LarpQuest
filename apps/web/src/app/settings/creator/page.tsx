import { requireUser } from '@/lib/auth';
import { getCreatorEnabled } from '@/lib/engine/profiles';

import { CreatorSwitch } from './creator-switch';

export default async function CreatorSettingsPage() {
  const user = await requireUser();
  const enabled = await getCreatorEnabled(user.id);

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 p-4 sm:p-8">
      <div>
        <h1 className="font-heading text-xl font-semibold sm:text-2xl">Creator mode</h1>
        <p className="text-sm text-muted-foreground">Signed in as {user.email}.</p>
      </div>

      <div className="rounded-lg border p-4">
        <h2 className="font-medium">Use creator mode</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Creator mode adds tools for people who stream or share their stories, such as links your audience can open and
          polls they can vote in. It only changes your own account.
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          Switching it on shows a Creator mode section on stories where you are an owner, GM or player. Each tool there
          still has to be approved by a story owner or GM before it works.
        </p>
        <CreatorSwitch enabled={enabled} />
      </div>
    </main>
  );
}
