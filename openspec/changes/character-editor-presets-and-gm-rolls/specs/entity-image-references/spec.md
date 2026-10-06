## ADDED Requirements

### Requirement: A story member may attach reference images to any entity in the story
Any member of a story SHALL be able to upload one or more reference images to any entity in that story. Uploaded images SHALL be stored in Supabase Storage with a row recording the entity, story, storage path, and uploader. This matches the story's existing entity-field-edit permission exactly — story membership, not claim/control — rather than introducing a stricter per-entity ownership rule that does not otherwise exist. A user who is not a member of the story MUST be rejected.

#### Scenario: A GM uploads a reference image to any entity
- **WHEN** the story's owner or GM uploads an image to any entity in the story
- **THEN** the image is stored and a row is recorded linking it to that entity

#### Scenario: A player uploads a reference image to an entity they do not control
- **WHEN** a player who is a member of the story uploads a reference image to an entity they do not control
- **THEN** the upload succeeds, matching the permission that already governs editing that entity's other fields

#### Scenario: A non-member cannot upload
- **WHEN** a user who is not a member of the story attempts to upload a reference image to one of its entities
- **THEN** the system rejects the request

### Requirement: Reference images are readable by every story member
Any member of a story SHALL be able to view the reference images attached to any entity in that story. A non-member MUST NOT be able to read them.

#### Scenario: A player views another character's reference images
- **WHEN** a player who is a member of the story requests the reference images for an entity they do not control
- **THEN** the images are returned

#### Scenario: A non-member cannot read reference images
- **WHEN** a user who is not a member of the story requests an entity's reference images
- **THEN** the system rejects the request

### Requirement: A reference image may be deleted by its uploader or by the owner/GM
The user who uploaded a reference image, or the story's owner or GM, SHALL be able to delete it. Any other member MUST be rejected.

#### Scenario: Uploader deletes their own image
- **WHEN** the user who uploaded a reference image deletes it
- **THEN** the image and its row are removed

#### Scenario: GM deletes an image they did not upload
- **WHEN** the story's GM deletes a reference image uploaded by a player
- **THEN** the image and its row are removed

#### Scenario: A different player cannot delete another player's image
- **WHEN** a player who neither uploaded a reference image nor holds role owner/gm attempts to delete it
- **THEN** the system rejects the request

### Requirement: Reference images are display-only in this capability
Uploading a reference image SHALL NOT trigger any model call, image analysis, or use as generation input. Display and storage only.

#### Scenario: Upload triggers no model call
- **WHEN** a reference image is uploaded
- **THEN** no `usage_log` row is written and no AI role is invoked as a result
