-- ============================================================================
-- NFC Mini Player — Esquema PostgreSQL + RLS + Storage para Supabase
-- Cole este script no SQL Editor do seu projeto Supabase e execute (Run).
-- ============================================================================

-- 1. Extensão para UUIDs
create extension if not exists "pgcrypto";

-- 2. Tabela de Álbuns
create table if not exists public.albums (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  artist text not null,
  slug text not null unique,
  cover_url text not null default '',
  description text not null default '',
  release_year text not null default '',
  genre text not null default '',
  credits text not null default '',
  production text not null default '',
  creative_process text not null default '',
  edition_number text not null default '',
  price text not null default '',
  buy_url text not null default '',
  artist_bio text not null default '',
  show_in_store boolean not null default true,
  is_featured boolean not null default false,
  catalog_origin text not null default 'own' check (catalog_origin in ('own', 'partner')),
  status text not null default 'draft' check (status in ('draft', 'published')),
  access_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Tabela de Faixas (Tracks)
create table if not exists public.tracks (
  id uuid primary key default gen_random_uuid(),
  album_id uuid not null references public.albums(id) on delete cascade,
  title text not null,
  audio_url text not null,
  lyrics text not null default '',
  credits text not null default '',
  track_number integer not null default 1,
  duration integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. Índices para performance
create index if not exists idx_albums_slug on public.albums (slug);
create index if not exists idx_albums_status on public.albums (status);
create index if not exists idx_tracks_album_order on public.tracks (album_id, track_number);

-- 5. Trigger para atualizar updated_at automaticamente (sem alterar ao incrementar access_count)
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  if (to_jsonb(new) - 'access_count' - 'updated_at') is distinct from (to_jsonb(old) - 'access_count' - 'updated_at') then
    new.updated_at = now();
  end if;
  return new;
end;
$$;

-- Função RPC pública para registrar acesso ao link do álbum
create or replace function public.increment_album_access(album_slug text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.albums
  set access_count = access_count + 1
  where slug = album_slug and status = 'published';
end;
$$;

revoke all on function public.increment_album_access(text) from public;
grant execute on function public.increment_album_access(text) to anon, authenticated;

drop trigger if exists trg_albums_updated_at on public.albums;
create trigger trg_albums_updated_at
  before update on public.albums
  for each row execute function public.set_updated_at();

drop trigger if exists trg_tracks_updated_at on public.tracks;
create trigger trg_tracks_updated_at
  before update on public.tracks
  for each row execute function public.set_updated_at();

-- 6. Row Level Security (RLS)
alter table public.albums enable row level security;
alter table public.tracks enable row level security;

-- Políticas de Álbuns: público lê publicados; admin autenticado lê e gerencia tudo
drop policy if exists "Public can read published albums" on public.albums;
create policy "Public can read published albums"
  on public.albums for select
  to anon, authenticated
  using (status = 'published' or auth.role() = 'authenticated');

drop policy if exists "Authenticated admin can insert albums" on public.albums;
create policy "Authenticated admin can insert albums"
  on public.albums for insert
  to authenticated
  with check (true);

drop policy if exists "Authenticated admin can update albums" on public.albums;
create policy "Authenticated admin can update albums"
  on public.albums for update
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Authenticated admin can delete albums" on public.albums;
create policy "Authenticated admin can delete albums"
  on public.albums for delete
  to authenticated
  using (true);

-- Políticas de Faixas: público lê faixas de álbuns publicados; admin gerencia tudo
drop policy if exists "Public can read tracks of published albums" on public.tracks;
create policy "Public can read tracks of published albums"
  on public.tracks for select
  to anon, authenticated
  using (
    auth.role() = 'authenticated'
    or exists (
      select 1 from public.albums a
      where a.id = tracks.album_id and a.status = 'published'
    )
  );

drop policy if exists "Authenticated admin can insert tracks" on public.tracks;
create policy "Authenticated admin can insert tracks"
  on public.tracks for insert
  to authenticated
  with check (true);

drop policy if exists "Authenticated admin can update tracks" on public.tracks;
create policy "Authenticated admin can update tracks"
  on public.tracks for update
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Authenticated admin can delete tracks" on public.tracks;
create policy "Authenticated admin can delete tracks"
  on public.tracks for delete
  to authenticated
  using (true);

-- 7. Buckets de Storage (Capas e Áudios)
insert into storage.buckets (id, name, public)
values ('covers', 'covers', true)
on conflict (id) do update set public = true;

insert into storage.buckets (id, name, public)
values ('audio', 'audio', true)
on conflict (id) do update set public = true;

-- Políticas de Storage
drop policy if exists "Public read covers and audio" on storage.objects;
create policy "Public read covers and audio"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id in ('covers', 'audio'));

drop policy if exists "Authenticated admin can upload media" on storage.objects;
create policy "Authenticated admin can upload media"
  on storage.objects for insert
  to authenticated
  with check (bucket_id in ('covers', 'audio'));

drop policy if exists "Authenticated admin can update media" on storage.objects;
create policy "Authenticated admin can update media"
  on storage.objects for update
  to authenticated
  using (bucket_id in ('covers', 'audio'))
  with check (bucket_id in ('covers', 'audio'));

drop policy if exists "Authenticated admin can delete media" on storage.objects;
create policy "Authenticated admin can delete media"
  on storage.objects for delete
  to authenticated
  using (bucket_id in ('covers', 'audio'));
