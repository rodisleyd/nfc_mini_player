-- ============================================================================
-- NFC Mini Player — Migração v2 (Vitrine, Perfis Admin/Membro e Solicitações)
-- Execute este script no SQL Editor do Supabase para atualizar um banco existente.
-- ============================================================================

-- 1. Tabela de Perfis (diferencia Admin de Membro/Assinante)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null default '',
  full_name text not null default '',
  role text not null default 'member' check (role in ('admin', 'member')),
  subscription_status text not null default 'inactive' check (subscription_status in ('inactive', 'active', 'past_due', 'canceled')),
  subscription_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Promove usuários já cadastrados anteriormente no Auth para 'admin'
insert into public.profiles (id, email, role)
select id, coalesce(email, ''), 'admin'
from auth.users
on conflict (id) do nothing;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Trigger para novos cadastros entrarem como 'member' por padrão
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    'member'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Função auxiliar para checar se o usuário logado é admin
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

alter table public.profiles enable row level security;

drop policy if exists "Users can read own profile or admin reads all" on public.profiles;
create policy "Users can read own profile or admin reads all"
  on public.profiles for select
  to authenticated
  using (id = auth.uid() or public.is_admin());

drop policy if exists "Users can update own name" on public.profiles;
create policy "Users can update own name"
  on public.profiles for update
  to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- 2. Novos campos na tabela albums para Vitrine, Venda e Release do Artista
alter table public.albums add column if not exists price text not null default '';
alter table public.albums add column if not exists buy_url text not null default '';
alter table public.albums add column if not exists artist_bio text not null default '';
alter table public.albums add column if not exists show_in_store boolean not null default true;
alter table public.albums add column if not exists is_featured boolean not null default false;
alter table public.albums add column if not exists catalog_origin text not null default 'own';

-- Garante constraint de catalog_origin se ainda não existir
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'albums_catalog_origin_check'
  ) then
    alter table public.albums
      add constraint albums_catalog_origin_check
      check (catalog_origin in ('own', 'partner'));
  end if;
end $$;

-- 3. Atualiza políticas RLS de albums, tracks e storage para exigir public.is_admin()
drop policy if exists "Public can read published albums" on public.albums;
create policy "Public can read published albums"
  on public.albums for select
  to anon, authenticated
  using (status = 'published' or public.is_admin());

drop policy if exists "Authenticated admin can insert albums" on public.albums;
create policy "Authenticated admin can insert albums"
  on public.albums for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "Authenticated admin can update albums" on public.albums;
create policy "Authenticated admin can update albums"
  on public.albums for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Authenticated admin can delete albums" on public.albums;
create policy "Authenticated admin can delete albums"
  on public.albums for delete
  to authenticated
  using (public.is_admin());

drop policy if exists "Public can read tracks of published albums" on public.tracks;
create policy "Public can read tracks of published albums"
  on public.tracks for select
  to anon, authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.albums a
      where a.id = tracks.album_id and a.status = 'published'
    )
  );

drop policy if exists "Authenticated admin can insert tracks" on public.tracks;
create policy "Authenticated admin can insert tracks"
  on public.tracks for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "Authenticated admin can update tracks" on public.tracks;
create policy "Authenticated admin can update tracks"
  on public.tracks for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Authenticated admin can delete tracks" on public.tracks;
create policy "Authenticated admin can delete tracks"
  on public.tracks for delete
  to authenticated
  using (public.is_admin());

drop policy if exists "Authenticated admin can upload media" on storage.objects;
create policy "Authenticated admin can upload media"
  on storage.objects for insert
  to authenticated
  with check (bucket_id in ('covers', 'audio') and public.is_admin());

drop policy if exists "Authenticated admin can update media" on storage.objects;
create policy "Authenticated admin can update media"
  on storage.objects for update
  to authenticated
  using (bucket_id in ('covers', 'audio') and public.is_admin())
  with check (bucket_id in ('covers', 'audio') and public.is_admin());

drop policy if exists "Authenticated admin can delete media" on storage.objects;
create policy "Authenticated admin can delete media"
  on storage.objects for delete
  to authenticated
  using (bucket_id in ('covers', 'audio') and public.is_admin());

-- 4. Tabela de Solicitações de Produção ("Quero fazer meu Mini CD")
create table if not exists public.production_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  whatsapp text not null default '',
  artist_or_project text not null default '',
  quantity text not null default '',
  wants_store_listing boolean not null default true,
  message text not null default '',
  status text not null default 'new' check (status in ('new', 'contacted', 'in_production', 'completed')),
  created_at timestamptz not null default now()
);

create index if not exists idx_production_requests_created on public.production_requests (created_at desc);

alter table public.production_requests enable row level security;

drop policy if exists "Anyone can submit production request" on public.production_requests;
create policy "Anyone can submit production request"
  on public.production_requests for insert
  to anon, authenticated
  with check (true);

drop policy if exists "Only admin can read production requests" on public.production_requests;
create policy "Only admin can read production requests"
  on public.production_requests for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Only admin can update production requests" on public.production_requests;
create policy "Only admin can update production requests"
  on public.production_requests for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Only admin can delete production requests" on public.production_requests;
create policy "Only admin can delete production requests"
  on public.production_requests for delete
  to authenticated
  using (public.is_admin());
