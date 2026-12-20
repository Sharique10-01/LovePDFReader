-- Phase 1: store a small cover thumbnail (JPEG data URL, ~10-30 KB) with each document (BR-3.3)
alter table public.documents add column if not exists thumbnail text;
