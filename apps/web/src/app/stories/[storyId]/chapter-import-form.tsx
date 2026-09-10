'use client';

import { useActionState, useRef, useState } from 'react';

import {
  addChapterAction,
  type AddChapterActionState,
} from '@/app/stories/[storyId]/chapter-import-actions';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { MAX_MANUAL_CHAPTER_CHARACTERS } from '@/lib/engine/manual-chapter-constants';

const initialState: AddChapterActionState = { status: 'idle' };

export function ChapterImportForm({ storyId }: { storyId: string }) {
  const boundAction = addChapterAction.bind(null, storyId);
  const [state, action, pending] = useActionState(boundAction, initialState);
  const [prose, setProse] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function loadTextFile(file: File | undefined) {
    setFileError(null);
    if (file === undefined) return;

    if (!file.name.toLowerCase().endsWith('.txt') && file.type !== 'text/plain') {
      setFileError('Choose a plain-text .txt file.');
      if (fileInputRef.current !== null) fileInputRef.current.value = '';
      return;
    }

    if (file.size > MAX_MANUAL_CHAPTER_CHARACTERS * 4) {
      setFileError('That file is too large. Keep the chapter under 1,000,000 characters.');
      if (fileInputRef.current !== null) fileInputRef.current.value = '';
      return;
    }

    const text = await file.text();
    setProse(text);
    setFileName(file.name);
  }

  const characterCount = prose.length;
  const tooLarge = characterCount > MAX_MANUAL_CHAPTER_CHARACTERS;

  return (
    <form action={action} className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <label htmlFor="chapter-file" className="text-sm font-medium">
          Upload a .txt file
        </label>
        <input
          ref={fileInputRef}
          id="chapter-file"
          type="file"
          accept=".txt,text/plain"
          onChange={(event) => void loadTextFile(event.target.files?.[0])}
          className="block w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm file:mr-3 file:rounded file:border-0 file:bg-muted file:px-2 file:py-1 file:text-sm"
        />
        <p className="text-xs text-muted-foreground">
          The file is read into the form; it is not uploaded to storage.
        </p>
        {fileName !== null && <p className="text-xs text-muted-foreground">Loaded {fileName}</p>}
        {fileError !== null && <p className="text-sm text-destructive">{fileError}</p>}
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="chapter-prose" className="text-sm font-medium">
          Chapter text
        </label>
        <Textarea
          id="chapter-prose"
          name="prose"
          value={prose}
          onChange={(event) => setProse(event.target.value)}
          placeholder="Paste the chapter here, or load a .txt file above…"
          rows={24}
          required
          className="font-serif text-sm leading-relaxed"
        />
        <p className={`text-xs ${tooLarge ? 'text-destructive' : 'text-muted-foreground'}`}>
          {characterCount.toLocaleString()} / {MAX_MANUAL_CHAPTER_CHARACTERS.toLocaleString()} characters
        </p>
      </div>

      {state.status === 'error' && <p className="text-sm text-destructive">{state.message}</p>}

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending || tooLarge || fileError !== null}>
          {pending ? 'Adding chapter…' : 'Add chapter'}
        </Button>
        <span className="text-xs text-muted-foreground">
          It will be added as the next chapter in this story.
        </span>
      </div>
    </form>
  );
}
