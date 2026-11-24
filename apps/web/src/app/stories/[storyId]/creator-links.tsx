'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';

import { revokeLinkAction, rotateLinkAction, type LinkActionResult } from './creator-actions';
import { useCreatorAction } from './creator-use-action';

/**
 * One link (viewer or overlay). The full address exists only in this
 * component's state, composed from the path the action returned. It is shown
 * once, never put in a URL or a form field, and is gone after a reload.
 */
export function LinkControl({
  storyId,
  kind,
  label,
  usable,
  reasons,
}: {
  storyId: string;
  kind: 'viewer' | 'overlay';
  label: string;
  usable: boolean;
  reasons: string[];
}) {
  const rotate = useCreatorAction<LinkActionResult>(rotateLinkAction);
  const revoke = useCreatorAction<LinkActionResult>(revokeLinkAction);
  const [copied, setCopied] = useState(false);

  const created = rotate.result !== null && rotate.result.status === 'created' ? rotate.result : null;
  const fullUrl = created !== null ? `${window.location.origin}${created.path}` : null;
  const shown = revoke.result ?? (created === null ? rotate.result : null);

  async function copy() {
    if (fullUrl === null) return;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }


  return (
    <div className="flex flex-col gap-2 rounded-md border p-3 text-sm">
      <p className="font-medium">{label}</p>
      <p className="text-muted-foreground">
        Creating a new link replaces the old one and disconnects everyone who is using it. The full link is shown once,
        right after you create it, and cannot be shown again.
      </p>
      {!usable && <p className="text-muted-foreground">Not available: {reasons.length > 0 ? reasons.join(' ') : 'not approved yet.'}</p>}
      <div className="flex flex-wrap gap-2">
        {usable && <form
          onSubmit={(event) => {
            setCopied(false);
            revoke.clear();
            rotate.onSubmit(event);
          }}
        >
          <input type="hidden" name="storyId" value={storyId} />
          <input type="hidden" name="kind" value={kind} />
          <Button type="submit" variant="secondary" size="sm" disabled={rotate.pending}>
            {rotate.pending ? 'Creating…' : 'Create or replace link'}
          </Button>
        </form>}
        <form
          onSubmit={(event) => {
            rotate.clear();
            revoke.onSubmit(event);
          }}
        >
          <input type="hidden" name="storyId" value={storyId} />
          <input type="hidden" name="kind" value={kind} />
          <Button type="submit" variant="outline" size="sm" disabled={revoke.pending}>
            {revoke.pending ? 'Switching off…' : 'Switch off'}
          </Button>
        </form>
      </div>
      {fullUrl !== null && (
        <div className="flex flex-col gap-2 rounded-md bg-muted p-2">
          <p className="font-medium">Copy this link now. It will not be shown again.</p>
          <code className="break-all text-xs">{fullUrl}</code>
          <Button type="button" size="sm" variant="secondary" onClick={copy} className="self-start">
            {copied ? 'Copied' : 'Copy link'}
          </Button>
        </div>
      )}
      {shown !== null && shown.status !== 'created' && (
        <p role="status" className={shown.status === 'error' ? 'text-destructive' : 'text-muted-foreground'}>
          {shown.message}
        </p>
      )}
    </div>
  );
}
