-- Cloud-saved Video Studio projects. One row per project name per user.
-- Only the timeline (JSON) and media names are stored. Video, image and audio
-- files stay on the user's device and are re-linked by file name on open.
create table if not exists public.studio_projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  state jsonb not null check (pg_column_size(state) <= 1500000),
  media jsonb not null default '[]'::jsonb check (pg_column_size(media) <= 100000),
  clip_count integer not null default 0 check (clip_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, name)
);

create index if not exists studio_projects_user_updated_idx
  on public.studio_projects (user_id, updated_at desc);

alter table public.studio_projects enable row level security;

create policy "studio_projects_select_own" on public.studio_projects
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "studio_projects_insert_own" on public.studio_projects
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "studio_projects_update_own" on public.studio_projects
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "studio_projects_delete_own" on public.studio_projects
  for delete to authenticated using ((select auth.uid()) = user_id);

create or replace function public.studio_projects_touch()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists studio_projects_touch on public.studio_projects;
create trigger studio_projects_touch before update on public.studio_projects
  for each row execute function public.studio_projects_touch();
