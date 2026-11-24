'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';

/**
 * Runs a server action from a form without useActionState, so the previous
 * result (which can hold a one-time link) is never posted back to the server.
 */
export function useCreatorAction<R extends { message: string }>(action: (formData: FormData) => Promise<R>) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<R | null>(null);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      setResult(await action(formData));
      router.refresh();
    });
  }

  return { pending, result, onSubmit, clear: () => setResult(null) };
}
