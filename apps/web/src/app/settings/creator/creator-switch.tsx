'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';

import { setCreatorEnabledAction, type CreatorSwitchResult } from './actions';

export function CreatorSwitch({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<CreatorSwitchResult | null>(null);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      setResult(await setCreatorEnabledAction(formData));
      router.refresh();
    });
  }

  return (
    <form onSubmit={onSubmit} className="mt-3 flex flex-col gap-2">
      <input type="hidden" name="enabled" value={enabled ? 'false' : 'true'} />
      <p className="text-sm">
        Creator mode is currently <strong>{enabled ? 'on' : 'off'}</strong>.
      </p>
      <Button type="submit" variant="secondary" disabled={pending} className="self-start">
        {pending ? 'Saving…' : enabled ? 'Switch off' : 'Switch on'}
      </Button>
      {result !== null && (
        <p role="status" className={result.status === 'error' ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}>
          {result.message}
        </p>
      )}
    </form>
  );
}
