-- ============================================================================
-- NFC Mini Player — Migração v3 (Contagem de Acessos por Álbum / Link NFC)
-- Execute este script no SQL Editor do Supabase e clique em Run.
-- ============================================================================

-- 1. Adiciona coluna access_count na tabela albums
alter table public.albums add column if not exists access_count integer not null default 0;

-- 2. Garante que incrementar apenas access_count não altere updated_at do álbum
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

-- 3. Função segura (RPC) para incrementar +1 acesso quando um álbum publicado é aberto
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
