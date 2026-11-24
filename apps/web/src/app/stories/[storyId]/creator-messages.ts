import { CreatorSettingsValidationError, type CreatorAccessReason } from '@/lib/creator/settings';
import { PollValidationError } from '@/lib/creator/polls';
import { InsufficientRoleError, NotAMemberError } from '@/lib/engine/membership';
import { ProfileRequiredError } from '@/lib/engine/profiles';
import { RateLimitExceededError } from '@/lib/rate-limit';

import { pluginName } from './creator-plugin-info';

/**
 * Every service outcome and error becomes one short plain sentence here.
 * No service, database or internal error text is ever passed through: an
 * outcome or error this file does not know gets the generic message.
 */

export const GENERIC_FAILURE = 'Something went wrong and nothing was changed. Try again in a moment.';
export const INVALID_REQUEST = 'That request was not valid. Reload the page and try again.';
export const TURN_BLOCKED =
  'The turn is locked or being generated, so a poll cannot be started or confirmed right now. Try again when the next turn opens.';

function reasonMessage(reason: CreatorAccessReason): string {
  switch (reason.code) {
    case 'account_flag_off':
      return 'Creator mode is switched off for your account.';
    case 'not_a_member':
      return 'You are not a member of this story.';
    case 'spectator':
      return 'Spectators cannot use creator tools.';
    case 'malformed_settings':
      return 'Your saved creator settings could not be read. Save them again.';
    case 'unknown_plugin':
      return 'That feature does not exist.';
    case 'not_enabled':
      return `${pluginName(reason.slug)} is not switched on.`;
    case 'not_approved':
      return `${pluginName(reason.slug)} has not been approved by the owner or a GM.`;
    case 'dependency_missing':
      return `${pluginName(reason.slug)} must be on and approved first.`;
    default:
      return GENERIC_FAILURE;
  }
}

/** Reasons from getCreatorAccess as short sentences, in order. */
export function reasonMessages(reasons: readonly CreatorAccessReason[]): string[] {
  return reasons.map(reasonMessage);
}

export function reasonsText(reasons: readonly CreatorAccessReason[]): string {
  const messages = reasonMessages(reasons);
  return messages.length > 0 ? messages.join(' ') : GENERIC_FAILURE;
}

function waitText(seconds: number): string {
  return seconds < 60 ? `${seconds} seconds` : `${Math.ceil(seconds / 60)} minutes`;
}

/** Messages for thrown errors the services are known to raise; anything else is generic. */
export function errorMessage(error: unknown): string {
  if (error instanceof RateLimitExceededError) {
    return `Too many requests. Try again in ${waitText(error.retryAfterSeconds)}.`;
  }
  if (error instanceof PollValidationError) {
    return 'Check the poll: the title and each option must be 1 to 200 characters, with 2 to 5 different options.';
  }
  if (error instanceof CreatorSettingsValidationError) {
    return 'Those settings are not valid. Check that the poll length is a whole number of seconds from 15 to 1800.';
  }
  if (error instanceof NotAMemberError) return 'You are not a member of this story.';
  if (error instanceof InsufficientRoleError) return 'Your role in this story does not allow that.';
  if (error instanceof ProfileRequiredError) return 'Choose a username on the Account page first, then try again.';
  return GENERIC_FAILURE;
}

type OutcomeLike = { outcome: string; reasons?: readonly CreatorAccessReason[] };

const COMMON_OUTCOMES: Record<string, string> = {
  refused_actor: 'You cannot do that for this character.',
  refused_poll: 'That poll is not yours or no longer exists.',
  not_found: 'That poll is not yours or no longer exists.',
  refused_state: TURN_BLOCKED,
  invalid_poll: 'Check the poll: the title and each option must be 1 to 200 characters, with 2 to 5 different options.',
  invalid_duration: 'Choose a poll length from 15 seconds to 30 minutes.',
  conflict: 'The poll changed at the same time, or another poll is already open. Reload and try again.',
  closed: 'That poll is already closed.',
};

function fromTable(table: Record<string, string>, result: OutcomeLike): string {
  if (result.outcome === 'refused_access' && result.reasons !== undefined) return reasonsText(result.reasons);
  return table[result.outcome] ?? COMMON_OUTCOMES[result.outcome] ?? GENERIC_FAILURE;
}

export function draftMessage(result: OutcomeLike): string {
  return fromTable({ success: 'Poll saved as a draft.' }, result);
}

export function startMessage(result: OutcomeLike): string {
  return fromTable({ success: 'Poll started. Your audience can vote now.' }, result);
}

export function closeMessage(result: OutcomeLike): string {
  return fromTable({ success: 'Poll closed. Check the result below.', repeat: 'Poll already closed. Check the result below.' }, result);
}

export function cancelMessage(result: OutcomeLike): string {
  return fromTable(
    { success: 'Poll cancelled.', refused_state: 'A closed poll cannot be cancelled. Confirm it or leave it.' },
    result,
  );
}

export function confirmMessage(result: OutcomeLike): string {
  return fromTable(
    {
      success: 'Confirmed. The result was submitted as your character’s action.',
      repeat: 'This poll was already confirmed. It cannot be confirmed again.',
      cancelled: 'A cancelled poll cannot be confirmed.',
      not_closed: 'Close the poll before confirming it.',
      choice_required: 'The vote was tied or empty. Pick one of the options to confirm.',
      invalid_choice: 'That choice is not one of the options.',
      invalid_content: 'The action text must be 1 to 200 characters.',
    },
    result,
  );
}

export function rotateMessage(result: OutcomeLike): string {
  return fromTable(
    {
      conflict: 'Another change happened at the same time. Try again.',
      refused_actor: 'You cannot manage links in this story.',
      unavailable: 'Links are unavailable right now. Try again later.',
      invalid_kind: INVALID_REQUEST,
      invalid_hash: GENERIC_FAILURE,
    },
    result,
  );
}

export function revokeMessage(result: OutcomeLike): string {
  return fromTable(
    {
      success: 'Link switched off. Anyone using it is disconnected.',
      repeat: 'That link was already switched off.',
      not_found: 'There is no link to switch off.',
      refused_actor: 'You cannot manage links in this story.',
      invalid_kind: INVALID_REQUEST,
    },
    result,
  );
}
