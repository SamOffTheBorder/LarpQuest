'use client';

import { useActionState, useState, useTransition } from 'react';

import { applySchemaEditAction, proposeSchemaEditAction, type SchemaEditorState } from '@/app/stories/[storyId]/world/schema-actions';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { FIELD_VOCABULARY, fieldTypeNoun } from '@/lib/engine/field-vocabulary';
import type { FieldType } from '@/lib/engine/schema';
import type { SchemaEditOperation } from '@/lib/engine/schema-editing';

/**
 * The world schema editor.
 *
 * Two ways in, on purpose. The AI box is the fast path — describe the change
 * and review what comes back. The manual list underneath is the escape hatch
 * for when the model misreads the request; without it, a wrong proposal would
 * leave the GM with nothing but re-prompting.
 *
 * Nothing here shows a raw field type. Every type is named through
 * FIELD_VOCABULARY, the same wording used in the prompt the model saw and on
 * the character sheet, so the words mean one thing throughout the app.
 */

const initialState: SchemaEditorState = { status: 'idle' };

/** A proposed operation, described to the GM in the same words the character
 * sheet uses. */
function describeOperation(operation: SchemaEditOperation): { verb: string; detail: string } {
  if (operation.op === 'add_field') {
    return {
      verb: 'Add',
      detail: `${operation.field.label ?? operation.field.key} — ${fieldTypeNoun(operation.field.type)}`,
    };
  }

  if (operation.op === 'remove_field') {
    return { verb: 'Remove', detail: operation.key };
  }

  if (operation.op === 'set_character_like') {
    return {
      verb: 'Change',
      detail: operation.value ? 'treat as a character type' : 'stop treating as a character type',
    };
  }

  return {
    verb: 'Change',
    detail: `${operation.key} → ${operation.field.label ?? operation.field.key} (${fieldTypeNoun(operation.field.type)})`,
  };
}

const VERB_TONE: Record<string, string> = {
  Add: 'text-emerald-600 dark:text-emerald-400',
  Remove: 'text-destructive',
  Change: 'text-amber-600 dark:text-amber-400',
};

function OperationList({ operations }: { operations: readonly SchemaEditOperation[] }) {
  return (
    <ul className="flex flex-col gap-1">
      {operations.map((operation, index) => {
        const { verb, detail } = describeOperation(operation);
        return (
          <li key={index} className="flex gap-2 text-sm">
            <span className={`font-medium ${VERB_TONE[verb] ?? ''}`}>{verb}</span>
            <span>{detail}</span>
            <span className="text-muted-foreground">on {operation.entityType}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Manual add — the escape hatch. Field kinds are listed by their plain
 * names, with an example, so choosing one needs no schema knowledge. */
function ManualFieldForm({
  entityTypes,
  onAdd,
  disabled,
}: {
  entityTypes: readonly string[];
  onAdd: (operation: SchemaEditOperation) => void;
  disabled: boolean;
}) {
  const [label, setLabel] = useState('');
  const [type, setType] = useState<FieldType>('text');
  const [entityType, setEntityType] = useState(entityTypes[0] ?? 'character');

  const key = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  return (
    <div className="flex flex-col gap-3 rounded-md border p-3">
      <p className="text-sm font-medium">Add a field yourself</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          value={label}
          onChange={(event) => setLabel(event.target.value)}
          placeholder="What is it called? e.g. Backstory"
          className="sm:flex-1"
        />
        {entityTypes.length > 1 && (
          <select
            value={entityType}
            onChange={(event) => setEntityType(event.target.value)}
            className="rounded-md border bg-background px-3 py-2 text-sm"
          >
            {entityTypes.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-xs text-muted-foreground">What kind of thing is it?</label>
        <select
          value={type}
          onChange={(event) => setType(event.target.value as FieldType)}
          className="rounded-md border bg-background px-3 py-2 text-sm"
        >
          {(Object.keys(FIELD_VOCABULARY) as FieldType[]).map((fieldType) => (
            <option key={fieldType} value={fieldType}>
              {FIELD_VOCABULARY[fieldType].noun}
            </option>
          ))}
        </select>
        <p className="text-xs text-muted-foreground">
          {FIELD_VOCABULARY[type].description} <span className="italic">{FIELD_VOCABULARY[type].example}</span>
        </p>
      </div>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={disabled || key.length === 0 || type === 'resource' || type === 'enum'}
        onClick={() => {
          onAdd({
            op: 'add_field',
            entityType,
            // `resource` and `enum` need extra settings (a maximum, a list of
            // options) that this quick form does not collect, so they are
            // disabled here and left to the AI box, which supplies them.
            field: { key, type, label: label.trim() } as SchemaEditOperation extends { field: infer F } ? F : never,
          });
          setLabel('');
        }}
      >
        Add to this change
      </Button>
      {(type === 'resource' || type === 'enum') && (
        <p className="text-xs text-muted-foreground">
          A {FIELD_VOCABULARY[type].noun.toLowerCase()} needs extra settings. Describe it in the box above and the
          assistant will fill them in.
        </p>
      )}
    </div>
  );
}

export function SchemaEditor({
  storyId,
  entityTypes,
  effectiveModel,
}: {
  storyId: string;
  entityTypes: readonly string[];
  effectiveModel: string;
}) {
  const [state, formAction, pending] = useActionState(
    proposeSchemaEditAction.bind(null, storyId),
    initialState,
  );
  const [manual, setManual] = useState<SchemaEditOperation[]>([]);
  const [applied, setApplied] = useState<SchemaEditorState | null>(null);
  const [upgradeStory, setUpgradeStory] = useState(true);
  const [applying, startApply] = useTransition();

  const proposed = state.status === 'proposed' ? state.operations : [];
  const pendingOperations = [...proposed, ...manual];
  const result = applied ?? state;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Character sheets</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">
          Change what every character in this world keeps track of. Describe it in your own words, or add a field
          yourself below.
        </p>

        <form action={formAction} className="flex flex-col gap-2">
          <Textarea
            name="request"
            rows={2}
            placeholder="e.g. Characters should have a backstory, and track how each village regards them."
          />
          <input type="hidden" name="model" value="" />
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">Using {effectiveModel}</p>
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? 'Thinking…' : 'Suggest changes'}
            </Button>
          </div>
        </form>

        {result.status === 'error' && (
          <p className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">{result.message}</p>
        )}

        {result.status === 'applied' && (
          <p className="rounded-md border border-emerald-500/40 bg-emerald-500/5 p-3 text-sm">{result.message}</p>
        )}

        {state.status === 'proposed' && applied === null && (
          <p className="rounded-md bg-muted/50 p-3 text-sm">{state.reasoning}</p>
        )}

        <ManualFieldForm
          entityTypes={entityTypes}
          disabled={applying}
          onAdd={(operation) => setManual((current) => [...current, operation])}
        />

        {pendingOperations.length > 0 && applied === null && (
          <div className="flex flex-col gap-3 rounded-md border p-3">
            <p className="text-sm font-medium">This change</p>
            <OperationList operations={pendingOperations} />

            {state.status === 'proposed' &&
              state.warnings.map((warning, index) => (
                <p key={index} className="rounded-md border border-amber-500/40 bg-amber-500/5 p-2 text-xs">
                  {warning.message}
                </p>
              ))}

            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={upgradeStory}
                onChange={(event) => setUpgradeStory(event.target.checked)}
              />
              Use it in this story right away
            </label>
            <p className="text-xs text-muted-foreground">
              Your world is saved as a new version either way, so you can always go back to how it was.
            </p>

            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                disabled={applying}
                onClick={() => {
                  startApply(async () => {
                    const outcome = await applySchemaEditAction(storyId, pendingOperations, upgradeStory);
                    setApplied(outcome);
                    if (outcome.status === 'applied') setManual([]);
                  });
                }}
              >
                {applying ? 'Saving…' : 'Save change'}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={applying}
                onClick={() => {
                  setManual([]);
                  setApplied(null);
                }}
              >
                Discard
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
