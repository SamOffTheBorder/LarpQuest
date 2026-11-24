'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

import { saveApprovalsAction, saveOwnSettingsAction } from './creator-actions';
import type { MemberApprovalRow, PluginRow } from './creator-panel-data';
import { approvedField, enabledField, settingField } from './creator-settings-form';
import { useCreatorAction } from './creator-use-action';

function Message({ result }: { result: { status: string; message: string } | null }) {
  if (result === null) return null;
  return (
    <p role="status" className={result.status === 'error' ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}>
      {result.message}
    </p>
  );
}

/** The member's own plugin choices. They can request and configure; approval is separate. */
export function OwnSettingsForm({
  storyId,
  plugins,
  canApprove,
}: {
  storyId: string;
  plugins: PluginRow[];
  canApprove: boolean;
}) {
  const { pending, result, onSubmit } = useCreatorAction(saveOwnSettingsAction);
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <input type="hidden" name="storyId" value={storyId} />
      {plugins.map((plugin) => (
        <div key={plugin.slug} className="flex flex-col gap-2 rounded-md border p-3">
          <label className="flex items-start gap-2 font-medium">
            <input type="checkbox" name={enabledField(plugin.slug)} defaultChecked={plugin.enabled} className="mt-1 size-4" />
            <span>{plugin.name}</span>
          </label>
          <p className="text-sm text-muted-foreground">{plugin.description}</p>
          {plugin.dependencies.length > 0 && (
            <p className="text-xs text-muted-foreground">Needs: {plugin.dependencies.join(', ')}.</p>
          )}
          <p className="text-sm">
            {plugin.usable
              ? 'On, approved and usable.'
              : `Not usable yet: ${plugin.reasons.length > 0 ? plugin.reasons.join(' ') : 'switch it on and ask for approval.'}`}
          </p>
          <p className="text-xs text-muted-foreground">
            {plugin.approved
              ? 'Approved by an owner or GM.'
              : canApprove
                ? 'Not approved yet. Approve it in the section below.'
                : 'Not approved yet. An owner or GM has to approve it; you cannot approve it yourself.'}
          </p>
          {plugin.fields.map((field) =>
            field.kind === 'boolean' ? (
              <label key={field.key} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name={settingField(plugin.slug, field.key)}
                  defaultChecked={field.value === true}
                  className="size-4"
                />
                {field.label}
              </label>
            ) : (
              <label key={field.key} className="flex flex-col gap-1 text-sm">
                {field.label}
                <Input
                  name={settingField(plugin.slug, field.key)}
                  defaultValue={String(field.value)}
                  inputMode="numeric"
                  pattern="[0-9]{1,5}"
                  className="max-w-40"
                />
              </label>
            ),
          )}
        </div>
      ))}
      <Message result={result} />
      <Button type="submit" variant="secondary" disabled={pending} className="self-start">
        {pending ? 'Saving…' : 'Save my settings'}
      </Button>
    </form>
  );
}

/** Owner and GM only: what a member asked for, and whether it is approved. */
export function ApprovalsForm({ storyId, member }: { storyId: string; member: MemberApprovalRow }) {
  const { pending, result, onSubmit } = useCreatorAction(saveApprovalsAction);
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2 rounded-md border p-3">
      <input type="hidden" name="storyId" value={storyId} />
      <input type="hidden" name="memberId" value={member.userId} />
      <p className="font-medium">
        {member.name}{member.isSelf ? ' (you)' : ''} <span className="text-sm font-normal text-muted-foreground">({member.role})</span>
      </p>
      {member.plugins.map((plugin) => (
        <label key={plugin.slug} className="flex items-center gap-2 text-sm">
          <input type="checkbox" name={approvedField(plugin.slug)} defaultChecked={plugin.approved} className="size-4" />
          <span>
            Approve {plugin.name}{' '}
            <span className="text-muted-foreground">({plugin.requested ? 'requested' : 'not requested'})</span>
          </span>
        </label>
      ))}
      <Message result={result} />
      <Button type="submit" variant="secondary" size="sm" disabled={pending} className="self-start">
        {pending ? 'Saving…' : 'Save approvals'}
      </Button>
    </form>
  );
}
