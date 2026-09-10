'use client';

import { useActionState, useState } from 'react';

import {
  updateChapterFormatAction,
  type SettingsActionState,
} from '@/app/stories/[storyId]/settings-actions';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { CHAPTER_FORMATS, type ChapterFormat } from '@/lib/engine/chapter-formats';

const initialState: SettingsActionState = { status: 'idle' };

const LABELS: Record<ChapterFormat, string> = {
  standard: 'Standard — flexible prose',
  campaign: 'Campaign — choices, checks, status, and options',
};

export function ChapterFormatSettings({
  storyId,
  chapterFormat,
}: {
  storyId: string;
  chapterFormat: ChapterFormat;
}) {
  const boundAction = updateChapterFormatAction.bind(null, storyId);
  const [state, action, pending] = useActionState(boundAction, initialState);
  const [selectedFormat, setSelectedFormat] = useState<ChapterFormat>(chapterFormat);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Chapter format</CardTitle>
        <CardDescription>
          Applies to future generations only. Existing chapters are never rewritten.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={action} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <label htmlFor="storyChapterFormat" className="text-sm font-medium">
              Output structure
            </label>
            <Select
              name="chapterFormat"
              value={selectedFormat}
              onValueChange={(value) => {
                if (value !== null) setSelectedFormat(value as ChapterFormat);
              }}
            >
              <SelectTrigger id="storyChapterFormat" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CHAPTER_FORMATS.map((format) => (
                  <SelectItem key={format} value={format}>
                    {LABELS[format]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button type="submit" disabled={pending}>
            {pending ? 'Saving…' : 'Save format'}
          </Button>
          {state.status === 'error' && (
            <p className="text-sm text-destructive">{state.message}</p>
          )}
        </form>
      </CardContent>
    </Card>
  );
}
