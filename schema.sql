-- À coller dans Supabase : SQL Editor > New query > Run. Peut être relancé sans risque.

create table if not exists public.docs (
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  col        text not null,
  id         text not null,
  data       jsonb not null,
  updated_at timestamptz not null default clock_timestamp(),
  primary key (user_id, col, id)
);

-- Date de modification tenue par la base
create or replace function public.docs_date() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := clock_timestamp(); return new; end $$;
drop trigger if exists docs_date on public.docs;
create trigger docs_date before insert or update on public.docs
  for each row execute function public.docs_date();

-- Chacun ne voit et ne modifie que ses propres lignes
alter table public.docs enable row level security;
drop policy if exists "mes docs" on public.docs;
create policy "mes docs" on public.docs for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.docs from anon;
grant select, insert, update, delete on public.docs to authenticated;

-- Modifie quelques champs d'un document sans écraser les autres
create or replace function public.maj_doc(p_col text, p_id text, p_data jsonb) returns timestamptz
language sql security invoker set search_path = '' as $$
  update public.docs set data = data || p_data
  where user_id = auth.uid() and col = p_col and id = p_id
  returning updated_at $$;
revoke execute on function public.maj_doc(text, text, jsonb) from public, anon;
grant execute on function public.maj_doc(text, text, jsonb) to authenticated;

-- Synchronisation en direct entre les appareils
do $$ begin
  alter publication supabase_realtime add table public.docs;
exception when duplicate_object then null; end $$;

-- Photos : espace privé, un dossier par compte
insert into storage.buckets (id, name, public) values ('photos', 'photos', false)
  on conflict (id) do nothing;
drop policy if exists "mes photos" on storage.objects;
create policy "mes photos" on storage.objects for all to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
