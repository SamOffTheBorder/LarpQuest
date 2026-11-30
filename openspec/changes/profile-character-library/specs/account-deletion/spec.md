## ADDED Requirements

### Requirement: Account deletion removes library images

Account deletion SHALL remove the user's `profile-character-images/<user_id>/` folder from storage before the user is deleted, in addition to the cascade of the user's library rows. No library image object MUST remain after the account is gone.

#### Scenario: Image folder removed
- **WHEN** a user with library images deletes their account
- **THEN** no object remains under `profile-character-images/<user_id>/`

#### Scenario: Other users' images untouched
- **WHEN** one user deletes their account
- **THEN** another user's library images are unchanged
