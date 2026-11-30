import { requireUser } from '@/lib/auth';
import { MAX_PROFILE_CHARACTERS, MAX_PROFILE_IMAGES, PROFILE_BUCKET, listProfileCharacters } from '@/lib/profile/characters';
import { createClient } from '@/lib/supabase/server';

import { CharacterEditor, NewCharacterForm, type EditorCharacter } from './library-forms';

export default async function CharacterLibraryPage() {
  const user = await requireUser();
  const db = await createClient();
  const characters = await listProfileCharacters(db, user.id);

  const editors: EditorCharacter[] = await Promise.all(
    characters.map(async (character) => ({
      id: character.id,
      name: character.name,
      data: character.data,
      images: await Promise.all(
        character.images.map(async (image) => {
          const { data } = await db.storage.from(PROFILE_BUCKET).createSignedUrl(image.storagePath, 3600);
          return { id: image.id, url: data?.signedUrl ?? null };
        }),
      ),
    })),
  );

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 p-4 sm:p-8">
      <div>
        <h1 className="font-heading text-xl font-semibold sm:text-2xl">My characters</h1>
        <p className="text-sm text-muted-foreground">
          Signed in as {user.email}. Characters saved here are yours alone. Use one in any story from its New character
          screen, or save a story character here from its page. Up to {MAX_PROFILE_CHARACTERS} characters and{' '}
          {MAX_PROFILE_IMAGES} images each.
        </p>
      </div>

      <section className="rounded-lg border p-4">
        <h2 className="font-medium">Add a character</h2>
        <NewCharacterForm />
      </section>

      {editors.length === 0 ? (
        <p className="text-sm text-muted-foreground">You have no saved characters yet.</p>
      ) : (
        editors.map((character) => (
          <section key={character.id} className="rounded-lg border p-4">
            <CharacterEditor character={character} />
          </section>
        ))
      )}
    </main>
  );
}
