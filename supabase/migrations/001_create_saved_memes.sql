-- OpenInv Meme Engine: saved_memes table and Row Level Security policies
-- Apply manually in Supabase Dashboard -> SQL Editor (or via `supabase db push`).
-- Never assume this migration has already been applied on the live project.

create table if not exists public.saved_memes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source text not null,
  meme_id text not null,
  title text not null,
  image_url text not null,
  preview_url text not null default '',
  page_url text not null default '',
  category text not null default '',
  tags text[] not null default '{}',
  saved_at timestamptz not null default now()
);

create unique index if not exists saved_memes_user_source_id_idx
  on public.saved_memes (user_id, source, meme_id);

create index if not exists saved_memes_user_saved_at_idx
  on public.saved_memes (user_id, saved_at desc);

alter table public.saved_memes enable row level security;

drop policy if exists "Users can read own saved memes" on public.saved_memes;
create policy "Users can read own saved memes"
  on public.saved_memes
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own saved memes" on public.saved_memes;
create policy "Users can insert own saved memes"
  on public.saved_memes
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own saved memes" on public.saved_memes;
create policy "Users can update own saved memes"
  on public.saved_memes
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own saved memes" on public.saved_memes;
create policy "Users can delete own saved memes"
  on public.saved_memes
  for delete
  to authenticated
  using (auth.uid() = user_id);

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.saved_memes to authenticated;
