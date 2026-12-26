-- Stage 3B (BR-7.9): a sticky note remembers the chapter it was placed in,
-- so the Notebook page can filter notes by chapter like highlights.
alter table public.sticky_notes add column if not exists chapter text;
