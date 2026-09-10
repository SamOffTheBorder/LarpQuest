-- A GM may explicitly submit an empty story action. Character actions remain
-- non-empty through application validation and the form's required field.
alter table submissions drop constraint if exists submissions_content_check;
