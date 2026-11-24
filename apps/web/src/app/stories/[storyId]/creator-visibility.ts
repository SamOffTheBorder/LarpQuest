/**
 * Whether the signed-in user is shown the Creator mode panel on a story page:
 * the account switch is on and they hold a playing or running role. Spectators
 * and non-members (role null) never see it, whatever the switch says.
 */
const PANEL_ROLES: readonly string[] = ['owner', 'gm', 'player'];

export function showCreatorPanel(accountEnabled: boolean, role: string | null): boolean {
  return accountEnabled && role !== null && PANEL_ROLES.includes(role);
}

/** Only an owner or GM can approve other members' plugins. */
export function canApprove(role: string | null): boolean {
  return role === 'owner' || role === 'gm';
}
