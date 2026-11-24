'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { NewEntityForm } from '@/app/stories/[storyId]/entities/new-entity-form';
import { NewSchemaEntityForm } from '@/app/stories/[storyId]/entities/entity-fields/new-schema-entity-form';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import type { EntitySchema } from '@/lib/engine/schema';

export function entityCreationOptions(entitySchema: EntitySchema | null): { value: string; label: string }[] {
  if (entitySchema === null) return [{ value: 'freeform', label: 'Freeform entity' }];
  return Object.entries(entitySchema.entity_types).map(([value, definition]) => ({
    value,
    label: definition.label,
  }));
}

/** A single "New" action that opens creation in a dialog; the type is chosen inside it. */
export function EntityCreationPicker({
  storyId,
  entitySchema,
  canRoll = false,
}: {
  storyId: string;
  entitySchema: EntitySchema | null;
  canRoll?: boolean;
}) {
  const [selectedType, setSelectedType] = useState<string>('');
  const [open, setOpen] = useState(false);
  const types = entityCreationOptions(entitySchema);

  // The create forms own their action state and the server actions return an
  // idle state on success, so the picker watches the form region instead:
  // submit -> submit button disabled (pending) -> enabled again with no error
  // shown = created, so close. `submitting` also swallows a second submit.
  const [region, setRegion] = useState<HTMLDivElement | null>(null);
  const submitting = useRef(false);
  const sawPending = useRef(false);

  const closeDialog = useCallback(() => {
    submitting.current = false;
    sawPending.current = false;
    setSelectedType('');
    setOpen(false);
  }, []);

  useEffect(() => {
    if (!open || region === null) return;
    const observer = new MutationObserver(() => {
      if (!submitting.current) return;
      const button = region.querySelector<HTMLButtonElement>('button[type="submit"]');
      if (button === null) return;
      if (button.disabled) {
        sawPending.current = true;
        return;
      }
      if (!sawPending.current) return;
      if (region.querySelector('.text-destructive') === null) {
        closeDialog();
      } else {
        // Failed: allow a retry.
        submitting.current = false;
        sawPending.current = false;
      }
    });
    observer.observe(region, { subtree: true, childList: true, attributes: true, characterData: true });
    return () => observer.disconnect();
  }, [open, region, closeDialog]);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        submitting.current = false;
        sawPending.current = false;
        setOpen(next);
      }}
    >
      <DialogTrigger render={<Button size="sm" />}>New</DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>New entity</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <label htmlFor="newEntityType" className="text-sm font-medium">
            Type
          </label>
          <select
            id="newEntityType"
            value={selectedType}
            onChange={(event) => setSelectedType(event.target.value)}
            className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm sm:w-64"
          >
            <option value="">Choose a type…</option>
            {types.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>

          <div
            ref={setRegion}
            onSubmitCapture={(event) => {
              if (submitting.current) {
                // A submit is already in flight: never create a duplicate.
                event.preventDefault();
                event.stopPropagation();
                return;
              }
              submitting.current = true;
              sawPending.current = false;
            }}
          >
            {selectedType === 'freeform' && entitySchema === null && <NewEntityForm key="freeform" storyId={storyId} />}
            {entitySchema !== null && selectedType.length > 0 && (
              <NewSchemaEntityForm
                key={selectedType}
                storyId={storyId}
                entitySchema={entitySchema}
                entityType={selectedType}
                canRoll={canRoll}
              />
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
