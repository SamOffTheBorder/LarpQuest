## ADDED Requirements

### Requirement: Invite by username without enumeration
A story owner or GM SHALL be able to invite a user by site username through the `invite_by_username` RPC. The RPC MUST always insert an invite row and MUST return the same `{ status: "sent" }` response whether or not the username exists or is already a member. The inviter's invite list MUST show the typed label as pending for every such row. The RPC SHALL be rate-limited per inviter. In the same migration, `profiles_select` MUST be narrowed so a user can read only their own profile, profiles of users they share a story with, and creator-enabled profiles.

#### Scenario: Unknown username
- **WHEN** a GM invites a username that has no account
- **THEN** the response is `{ status: "sent" }` and the invite list shows the label as pending

#### Scenario: Known username
- **WHEN** a GM invites a username that has an account
- **THEN** the response and the inviter-visible row shape are identical to the unknown case

#### Scenario: Profile listing narrowed
- **WHEN** a user queries `profiles` for users they share no story with and who are not creator-enabled
- **THEN** no rows are returned

### Requirement: Accepting or declining a username invite
The invited user SHALL see their own pending username invites and be able to accept or decline them. Accepting a valid invite MUST create the membership with the invite's role. When the invite names an intended character that is still unclaimed, accepting MUST assign control of it to the new member and append an `entity_history` row. Expired, revoked or declined invites MUST be refused.

#### Scenario: Accept with intended character
- **WHEN** the invitee accepts an invite whose intended character is unclaimed
- **THEN** they become a member and control that character

#### Scenario: Character claimed meanwhile
- **WHEN** the invitee accepts after the intended character was claimed by someone else
- **THEN** they become a member without the character and see a notice

#### Scenario: Expired invite
- **WHEN** the invitee accepts an invite past its expiry
- **THEN** the call fails with "invite no longer valid" and no membership is created
