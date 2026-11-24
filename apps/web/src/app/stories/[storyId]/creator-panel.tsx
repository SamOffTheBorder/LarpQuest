import { ApprovalsForm, OwnSettingsForm } from './creator-forms';
import { LinkControl } from './creator-links';
import type { CreatorPanelData } from './creator-panel-data';
import { PollControls } from './creator-polls';
import { canApprove } from './creator-visibility';

/**
 * Creator mode panel on the story page. The page decides whether to render it
 * at all (showCreatorPanel); everything here is plain data from the server.
 */
export function CreatorPanel({ data }: { data: CreatorPanelData }) {
  const mayApprove = canApprove(data.role);
  return (
    <details className="rounded-lg border p-4">
      <summary className="cursor-pointer font-medium">Creator mode</summary>
      <div className="mt-4 flex flex-col gap-6">
        <section className="flex flex-col gap-3">
          <h3 className="font-medium">Your plugins</h3>
          <p className="text-sm text-muted-foreground">
            Switch on the plugins you want to use in this story.{' '}
            {mayApprove
              ? 'As an owner or GM you approve plugins for members below, and for yourself in the same way.'
              : 'An owner or GM has to approve each one before it works. You cannot approve your own.'}
          </p>
          <OwnSettingsForm storyId={data.storyId} plugins={data.plugins} canApprove={mayApprove} />
        </section>

        {data.members !== null && (
          <section className="flex flex-col gap-3">
            <h3 className="font-medium">Member approvals</h3>
            <p className="text-sm text-muted-foreground">
              Approve or withdraw approval for what each member asked for. Withdrawing stops the plugin working for them.
            </p>
            {data.members.length === 0 ? (
              <p className="text-sm text-muted-foreground">No other members yet.</p>
            ) : (
              data.members.map((member) => <ApprovalsForm key={member.userId} storyId={data.storyId} member={member} />)
            )}
          </section>
        )}

        <section className="flex flex-col gap-3">
          <h3 className="font-medium">Links</h3>
          <LinkControl
            storyId={data.storyId}
            kind="viewer"
            label="Viewer link"
            usable={data.linksUsable.viewer}
            reasons={data.linkReasons.viewer}
          />
          <LinkControl
            storyId={data.storyId}
            kind="overlay"
            label="Overlay link"
            usable={data.linksUsable.overlay}
            reasons={data.linkReasons.overlay}
          />
        </section>

        <section className="flex flex-col gap-3">
          <h3 className="font-medium">Polls</h3>
          {data.polls !== null && data.characters.length > 1 && (
            <form method="get">
              <label>Character <select name="creatorCharacter" defaultValue={data.polls.characterId}>
                {data.characters.map((character) => <option key={character.id} value={character.id}>{character.name}</option>)}
              </select></label>
              <button type="submit">Show polls</button>
            </form>
          )}
          {data.polls !== null ? (
            <PollControls storyId={data.storyId} panel={data.polls} />
          ) : (
            <p className="text-sm text-muted-foreground">
              {data.pollsReasons.length > 0
                ? `Not available: ${data.pollsReasons.join(' ')}`
                : 'Polls need an open turn and a character you control.'}
            </p>
          )}
        </section>
      </div>
    </details>
  );
}
