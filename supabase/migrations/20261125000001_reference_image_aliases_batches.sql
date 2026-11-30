-- Reference images for chapter renders: character aliases, render batches and a primary reference image.
-- Schema only, no data changes. RLS is unchanged: the three new columns sit on tables whose policies already
-- gate every row through is_story_member(story_id) / story_members, so nothing becomes reachable outside it.

alter table entities add column aliases text[] not null default '{}';

alter table chapter_images add column batch_id uuid;
create index chapter_images_batch_idx on chapter_images (batch_id) where batch_id is not null;

alter table entity_reference_images add column is_primary boolean not null default false;
-- At most one primary image per entity.
create unique index entity_reference_images_one_primary_idx on entity_reference_images (entity_id) where is_primary;
