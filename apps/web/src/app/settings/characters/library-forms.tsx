'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

import {
  addLibraryImageAction,
  createLibraryCharacterAction,
  deleteLibraryCharacterAction,
  removeLibraryImageAction,
  updateLibraryCharacterAction,
  type LibraryActionResult,
} from './actions';

export interface EditorCharacter {
  id: string;
  name: string;
  data: Record<string, string>;
  images: { id: string; url: string | null }[];
}

const FIELDS: { key: string; label: string }[] = [
  { key: 'description', label: 'Description' },
  { key: 'appearance', label: 'Appearance' },
  { key: 'personality', label: 'Personality' },
  { key: 'attitudes', label: 'Attitudes' },
  { key: 'ambitions', label: 'Ambitions' },
  { key: 'backstory', label: 'Backstory' },
  { key: 'notes', label: 'Notes' },
];

function Status({ result }: { result: LibraryActionResult | null }) {
  if (result === null) return null;
  return (
    <p role="status" className={result.status === 'error' ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}>
      {result.message}
    </p>
  );
}

function useAction(action: (formData: FormData) => Promise<LibraryActionResult>, onOk?: () => void) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<LibraryActionResult | null>(null);
  function submit(formData: FormData) {
    startTransition(async () => {
      const next = await action(formData);
      setResult(next);
      if (next.status === 'ok') onOk?.();
      router.refresh();
    });
  }
  return { pending, result, submit };
}

function Fields({ values }: { values: Record<string, string> }) {
  return (
    <>
      {FIELDS.map((field) => (
        <label key={field.key} className="flex flex-col gap-1 text-sm">
          {field.label}
          <Textarea name={field.key} defaultValue={values[field.key] ?? ''} rows={2} />
        </label>
      ))}
    </>
  );
}

export function NewCharacterForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const { pending, result, submit } = useAction(createLibraryCharacterAction, () => formRef.current?.reset());

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submit(new FormData(event.currentTarget));
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="mt-3 flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm">
        Name
        <Input name="name" required maxLength={120} />
      </label>
      <Fields values={{}} />
      <Button type="submit" disabled={pending} className="self-start">
        {pending ? 'Adding…' : 'Add to my library'}
      </Button>
      <Status result={result} />
    </form>
  );
}

export function CharacterEditor({ character }: { character: EditorCharacter }) {
  const save = useAction(updateLibraryCharacterAction);
  const remove = useAction(deleteLibraryCharacterAction);
  const add = useAction(addLibraryImageAction);
  const dropImage = useAction(removeLibraryImageAction);
  const [confirming, setConfirming] = useState(false);

  return (
    <div className="flex flex-col gap-3">
      <form
        // The inputs are uncontrolled (defaultValue). After a save the server sends new values, so
        // remount on them; otherwise Base UI warns that the default changed after initialisation.
        key={JSON.stringify([character.name, character.data])}
        onSubmit={(event) => {
          event.preventDefault();
          save.submit(new FormData(event.currentTarget));
        }}
        className="flex flex-col gap-3"
      >
        <input type="hidden" name="id" value={character.id} />
        <label className="flex flex-col gap-1 text-sm">
          Name
          <Input name="name" defaultValue={character.name} required maxLength={120} />
        </label>
        <Fields values={character.data} />
        <Button type="submit" disabled={save.pending} className="self-start">
          {save.pending ? 'Saving…' : 'Save changes'}
        </Button>
        <Status result={save.result} />
      </form>

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">Images</h3>
        <div className="flex flex-wrap gap-3">
          {character.images.map((image) => (
            <form
              key={image.id}
              onSubmit={(event) => {
                event.preventDefault();
                dropImage.submit(new FormData(event.currentTarget));
              }}
              className="flex flex-col items-start gap-1"
            >
              <input type="hidden" name="id" value={image.id} />
              {image.url !== null ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={image.url} alt="" className="h-24 w-24 rounded-md border object-cover" />
              ) : (
                <div className="flex h-24 w-24 items-center justify-center rounded-md border text-xs text-muted-foreground">
                  Unavailable
                </div>
              )}
              <Button type="submit" variant="secondary" size="sm" disabled={dropImage.pending}>
                Remove
              </Button>
            </form>
          ))}
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            add.submit(new FormData(form));
            form.reset();
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <input type="hidden" name="id" value={character.id} />
          <input type="file" name="file" accept="image/png,image/jpeg,image/webp" required className="text-sm" />
          <Button type="submit" variant="secondary" size="sm" disabled={add.pending}>
            {add.pending ? 'Uploading…' : 'Add image'}
          </Button>
        </form>
        <Status result={add.result} />
        <Status result={dropImage.result} />
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!confirming) {
            setConfirming(true);
            return;
          }
          remove.submit(new FormData(event.currentTarget));
        }}
        className="flex flex-wrap items-center gap-2"
      >
        <input type="hidden" name="id" value={character.id} />
        <Button type="submit" variant="destructive" size="sm" disabled={remove.pending}>
          {confirming ? 'Confirm delete' : 'Delete'}
        </Button>
        {confirming && (
          <Button type="button" variant="secondary" size="sm" onClick={() => setConfirming(false)}>
            Cancel
          </Button>
        )}
        <Status result={remove.result} />
      </form>
    </div>
  );
}
