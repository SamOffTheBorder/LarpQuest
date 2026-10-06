'use client';

import { useState, useTransition } from 'react';

import {
  acceptSectionAction,
  addCastMemberAction,
  editSectionAction,
  rejectSectionAction,
  setCastMemberKeptAction,
  saveCastMemberAction,
  updateHookAction,
} from '@/app/stories/new/[draftId]/actions';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  effectiveContent,
  type HookItem,
  type PremiseCastMember,
  type PremiseDocument,
  type PremiseSectionKey,
} from '@/lib/engine/premise-schema';

/**
 * Per-section review: keep what works, cut what doesn't.
 *
 * Unlike the universe review's JSON textarea, premise sections are prose the
 * GM reads and rewrites in their own words — so editing is plain text, and
 * the list-shaped sections (hooks, cast) edit one line per item.
 *
 * Cast and hooks are both exceptions that earn their own controls: a cast
 * member is a list of independent characters, and cutting the whole section to
 * remove one of them would throw away the others (design.md decision 9). A
 * hook is two related fields (description + gate), and the generic
 * one-textarea-per-section editor has no way to edit two fields per list item
 * — so both get a dedicated list component instead of the generic
 * `SectionBody`/`toEditableText` path.
 */

const STATUS_VARIANT: Record<string, 'default' | 'secondary' | 'outline' | 'destructive'> = {
  accepted: 'default',
  edited: 'secondary',
  rejected: 'destructive',
  pending: 'outline',
};

const STATUS_LABEL: Record<string, string> = {
  accepted: 'Kept',
  edited: 'Edited',
  rejected: 'Cut',
  pending: 'Not reviewed',
};

function CastList({
  draftId,
  cast,
  disabled,
  warnings = {},
}: {
  draftId: string;
  cast: PremiseCastMember[];
  disabled: boolean;
  /** Keyed by cast member name — see `checkCastAgainstSchema`. Informational
   * only; never disables Keep/Cut/Edit. */
  warnings?: Record<string, string[]>;
}) {
  const [isPending, startTransition] = useTransition();
  const [editingIndex, setEditingIndex] = useState<number | 'new' | null>(null);

  return (
    <div className="flex flex-col gap-2">
      {cast.map((member, index) => {
        const memberWarnings = warnings[member.name] ?? [];

        return editingIndex === index ? (
          <CastMemberEditor
            key={`${member.name}-${index}`}
            member={member}
            onCancel={() => setEditingIndex(null)}
            onSave={(next) => startTransition(async () => {
              await saveCastMemberAction(draftId, index, next);
              setEditingIndex(null);
            })}
            pending={isPending}
          />
        ) : (
          <li
            key={`${member.name}-${index}`}
            className="flex items-start justify-between gap-3 rounded border p-2"
          >
            <div className={member.kept ? '' : 'opacity-50'}>
              <p className={`text-sm font-medium ${member.kept ? '' : 'line-through'}`}>
                {member.name}
                <span className="ml-2 font-normal text-muted-foreground">
                  {member.type} · {member.role}
                </span>
              </p>
              <p className="text-sm text-muted-foreground">{member.description}</p>
              {member.capabilities.length > 0 && (
                <p className="mt-1 text-xs text-muted-foreground">
                  {member.capabilities.map((c) => `${c.name} (${c.limit})`).join(' · ')}
                </p>
              )}
              {member.refusal !== undefined && (
                <p className="mt-1 text-xs text-muted-foreground">Refuses: {member.refusal}</p>
              )}
              {member.tell !== undefined && (
                <p className="mt-1 text-xs text-muted-foreground">Tell: {member.tell}</p>
              )}
              {member.privateTrigger !== undefined && (
                <p className="mt-1 text-xs italic text-muted-foreground">
                  Hidden from players: {member.privateTrigger.summary}
                </p>
              )}
              {memberWarnings.map((warning, warningIndex) => (
                <p key={warningIndex} className="mt-1 text-xs text-amber-600 dark:text-amber-500">
                  ⚠ {warning}
                </p>
              ))}
            </div>
            <div className="flex shrink-0 gap-2">
              <Button size="sm" variant="outline" disabled={disabled || isPending} onClick={() => setEditingIndex(index)}>
                Edit sheet
              </Button>
              <Button
                size="sm"
                variant={member.kept ? 'outline' : 'secondary'}
                disabled={disabled || isPending}
                onClick={() => startTransition(() => setCastMemberKeptAction(draftId, index, !member.kept))}
              >
                {member.kept ? 'Cut' : 'Restore'}
              </Button>
            </div>
          </li>
        );
      })}
      {editingIndex === 'new' ? (
        <CastMemberEditor
          member={blankCastMember()}
          onCancel={() => setEditingIndex(null)}
          onSave={(next) => startTransition(async () => {
            await addCastMemberAction(draftId, next);
            setEditingIndex(null);
          })}
          pending={isPending}
        />
      ) : (
        <Button type="button" variant="secondary" className="self-start" disabled={disabled || isPending} onClick={() => setEditingIndex('new')}>
          Add custom character
        </Button>
      )}
    </div>
  );
}

function blankCastMember(): PremiseCastMember {
  return { name: '', type: 'character', role: 'player character', description: '', kept: true, capabilities: [] };
}

function CastMemberEditor({ member, onSave, onCancel, pending }: { member: PremiseCastMember; onSave: (member: PremiseCastMember) => void; onCancel: () => void; pending: boolean }) {
  const [draft, setDraft] = useState(member);
  const [abilityText, setAbilityText] = useState(member.capabilities.map((ability) => `${ability.name} | ${ability.limit}`).join('\n'));
  const set = (key: 'name' | 'type' | 'role' | 'description' | 'refusal' | 'tell', value: string) => setDraft((current) => ({ ...current, [key]: value }));
  return <div className="flex flex-col gap-2 rounded border bg-muted/30 p-3">
    <p className="text-sm font-medium">Character sheet</p>
    <div className="grid gap-2 sm:grid-cols-2">
      <Input value={draft.name} onChange={(event) => set('name', event.target.value)} placeholder="Character name" />
      <Input value={draft.type} onChange={(event) => set('type', event.target.value)} placeholder="Type (for example: character)" />
    </div>
    <Input value={draft.role} onChange={(event) => set('role', event.target.value)} placeholder="Role in the party/story" />
    <Textarea value={draft.description} onChange={(event) => set('description', event.target.value)} rows={3} placeholder="Appearance, personality, history, and goals" />
    <Textarea value={abilityText} onChange={(event) => setAbilityText(event.target.value)} rows={3} placeholder={'Abilities — one per line: Ability name | hard limit, cost, or counterplay'} />
    <p className="text-xs text-muted-foreground">Every ability needs a limit. This is what lets the GM and the story keep it fair.</p>
    <div className="grid gap-2 sm:grid-cols-2">
      <Input value={draft.refusal ?? ''} onChange={(event) => set('refusal', event.target.value)} placeholder="Will not… (optional)" />
      <Input value={draft.tell ?? ''} onChange={(event) => set('tell', event.target.value)} placeholder="Visible tell (optional)" />
    </div>
    <div className="flex gap-2"><Button size="sm" disabled={pending} onClick={() => onSave({ ...draft, capabilities: abilityText.split('\n').map((line) => line.trim()).filter(Boolean).map((line) => { const [name = '', ...limits] = line.split('|'); return { name: name.trim(), limit: limits.join('|').trim() || 'Requires GM approval and a clear in-story cost.' }; }) })}>Save character</Button><Button type="button" size="sm" variant="ghost" onClick={onCancel}>Cancel</Button></div>
  </div>;
}

/**
 * The hooks section: each hook is a description plus a gate — the condition
 * that must genuinely occur on the page before it fires. Edited two fields at
 * a time via `updateHookAction`, never through the generic single-textarea
 * section editor.
 */
function HookList({
  draftId,
  hooks,
  disabled,
}: {
  draftId: string;
  hooks: HookItem[];
  disabled: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [draftDescription, setDraftDescription] = useState('');
  const [draftGate, setDraftGate] = useState('');

  return (
    <ul className="flex flex-col gap-2">
      {hooks.map((hook, index) =>
        editingIndex === index ? (
          <li key={index} className="flex flex-col gap-2 rounded border p-2">
            <Textarea
              value={draftDescription}
              onChange={(e) => setDraftDescription(e.target.value)}
              rows={2}
              aria-label="Hook description"
            />
            <Input
              value={draftGate}
              onChange={(e) => setDraftGate(e.target.value)}
              placeholder="Fires when: the specific thing that must happen on the page"
              aria-label="Hook gate"
            />
            <div className="flex gap-2">
              <Button
                size="sm"
                disabled={isPending}
                onClick={() =>
                  startTransition(async () => {
                    await updateHookAction(draftId, index, {
                      description: draftDescription,
                      gate: draftGate,
                    });
                    setEditingIndex(null);
                  })
                }
              >
                Save
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setEditingIndex(null)}>
                Cancel
              </Button>
            </div>
          </li>
        ) : (
          <li key={index} className="flex items-start justify-between gap-3 rounded border p-2">
            <div>
              <p className="text-sm">{hook.description}</p>
              <p className="text-xs text-muted-foreground">
                {hook.gate.length > 0 ? `Fires when: ${hook.gate}` : 'No gate set yet.'}
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              disabled={disabled || isPending}
              onClick={() => {
                setDraftDescription(hook.description);
                setDraftGate(hook.gate);
                setEditingIndex(index);
              }}
            >
              Edit
            </Button>
          </li>
        ),
      )}
    </ul>
  );
}

/** Render a section's content for reading. Lists render as lists. */
function SectionBody({ value }: { value: unknown }) {
  if (Array.isArray(value)) {
    return (
      <ul className="list-disc pl-5 text-sm">
        {value.map((item, index) => (
          <li key={index}>{typeof item === 'string' ? item : JSON.stringify(item)}</li>
        ))}
      </ul>
    );
  }

  return <p className="whitespace-pre-wrap text-sm">{String(value)}</p>;
}

/** Text the GM edits: one line per item for lists, the prose itself otherwise. */
function toEditableText(value: unknown): string {
  return Array.isArray(value) ? value.join('\n') : String(value);
}

function fromEditableText(text: string, wasArray: boolean): unknown {
  return wasArray
    ? text
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.length > 0)
    : text.trim();
}

export function SectionReview({
  draftId,
  sectionKey,
  label,
  description,
  document,
  castWarnings,
}: {
  draftId: string;
  sectionKey: PremiseSectionKey;
  label: string;
  description: string;
  document: PremiseDocument;
  /** Only meaningful when `sectionKey === 'cast'` — see `checkCastAgainstSchema`. */
  castWarnings?: Record<string, string[]>;
}) {
  const section = document[sectionKey];
  const displayed = effectiveContent(document, sectionKey);
  const [isPending, startTransition] = useTransition();
  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState('');

  const isCast = sectionKey === 'cast';
  const isHooks = sectionKey === 'hooks';
  // Both are structured lists with their own dedicated list component and
  // per-item editing — the generic single-textarea "Edit" button doesn't fit
  // either.
  const isStructuredList = isCast || isHooks;
  const isRejected = section.status === 'rejected';

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-2">
        <div>
          <CardTitle className="text-base">{label}</CardTitle>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>
        <Badge variant={STATUS_VARIANT[section.status] ?? 'outline'}>
          {STATUS_LABEL[section.status] ?? section.status}
        </Badge>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {editing ? (
          <div className="flex flex-col gap-2">
            <Textarea
              value={editValue}
              onChange={(event) => setEditValue(event.target.value)}
              rows={Array.isArray(displayed) ? 6 : 5}
            />
            {Array.isArray(displayed) && !isStructuredList && (
              <p className="text-xs text-muted-foreground">One per line.</p>
            )}
            <div className="flex gap-2">
              <Button
                size="sm"
                disabled={isPending}
                onClick={() =>
                  startTransition(async () => {
                    await editSectionAction(
                      draftId,
                      sectionKey,
                      fromEditableText(editValue, Array.isArray(displayed)),
                    );
                    setEditing(false);
                  })
                }
              >
                Save
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <div className={isRejected ? 'opacity-50' : ''}>
            {isCast ? (
              <CastList
                draftId={draftId}
                cast={displayed as PremiseCastMember[]}
                disabled={isRejected}
                {...(castWarnings !== undefined ? { warnings: castWarnings } : {})}
              />
            ) : isHooks ? (
              <HookList draftId={draftId} hooks={displayed as HookItem[]} disabled={isRejected} />
            ) : (
              <SectionBody value={displayed} />
            )}
          </div>
        )}

        {!editing && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant={section.status === 'accepted' ? 'default' : 'outline'}
              disabled={isPending}
              onClick={() => startTransition(() => acceptSectionAction(draftId, sectionKey))}
            >
              Keep
            </Button>
            {!isStructuredList && (
              <Button
                size="sm"
                variant="outline"
                disabled={isPending}
                onClick={() => {
                  setEditValue(toEditableText(displayed));
                  setEditing(true);
                }}
              >
                Edit
              </Button>
            )}
            <Button
              size="sm"
              variant={isRejected ? 'secondary' : 'outline'}
              disabled={isPending}
              onClick={() =>
                startTransition(() =>
                  isRejected
                    ? acceptSectionAction(draftId, sectionKey)
                    : rejectSectionAction(draftId, sectionKey),
                )
              }
            >
              {isRejected ? 'Undo cut' : 'Cut'}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
