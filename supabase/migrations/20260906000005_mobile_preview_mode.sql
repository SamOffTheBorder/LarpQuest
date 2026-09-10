-- Persist the optional narrow-canvas preview so desktop users can exercise
-- the same touch-friendly layout without resizing their browser window.
alter table user_preferences
  add column mobile_mode boolean not null default false;
