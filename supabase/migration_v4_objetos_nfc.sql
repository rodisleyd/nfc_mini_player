-- ============================================================================
-- NFC Mini Player — Migração v4 (Etapas 2 e 3: objetos_nfc + RLS + RPC restrita)
-- Execute este script completo no SQL Editor do Supabase após revisar.
-- ============================================================================

create table if not exists public.objetos_nfc (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique check (codigo ~ '^[A-HJ-NP-Z2-9]{8,10}$'),
  cliente_id uuid references public.profiles(id) on delete set null,
  rotulo text not null default '',
  conteudo_id uuid not null references public.albums(id) on delete cascade,
  status text not null default 'ativo' check (status in ('ativo', 'desativado')),
  acessos integer not null default 0 check (acessos >= 0),
  ultimo_acesso timestamptz,
  criado_em timestamptz not null default now()
);

create index if not exists idx_objetos_nfc_conteudo_id on public.objetos_nfc (conteudo_id);
create index if not exists idx_objetos_nfc_cliente_id on public.objetos_nfc (cliente_id);
create index if not exists idx_objetos_nfc_status on public.objetos_nfc (status);

-- ---------- ETAPA 3: SEGURANÇA (RLS + RPC restrita) ----------

alter table public.objetos_nfc enable row level security;

-- Bloqueia acesso direto para visitantes anônimos (chave anon)
revoke all on table public.objetos_nfc from anon;

-- Cliente autenticado vê apenas seus próprios objetos; admin vê tudo
drop policy if exists "Admin or owner can read objetos_nfc" on public.objetos_nfc;
create policy "Admin or owner can read objetos_nfc"
  on public.objetos_nfc for select
  to authenticated
  using (public.is_admin() or cliente_id = auth.uid());

-- Somente admin pode criar, alterar ou excluir objetos
drop policy if exists "Only admin can insert objetos_nfc" on public.objetos_nfc;
create policy "Only admin can insert objetos_nfc"
  on public.objetos_nfc for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "Only admin can update objetos_nfc" on public.objetos_nfc;
create policy "Only admin can update objetos_nfc"
  on public.objetos_nfc for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Only admin can delete objetos_nfc" on public.objetos_nfc;
create policy "Only admin can delete objetos_nfc"
  on public.objetos_nfc for delete
  to authenticated
  using (public.is_admin());

-- RPC restrita para a rota pública /t/CODIGO:
-- Ativo + álbum publicado -> soma +1 em acessos, atualiza ultimo_acesso e devolve apenas o slug.
-- Desativado, inexistente ou álbum não publicado -> devolve NULL (resposta idêntica, sem vazar dados).
create or replace function public.resolver_objeto_nfc(p_codigo text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_slug text;
begin
  update public.objetos_nfc o
  set
    acessos = o.acessos + 1,
    ultimo_acesso = now()
  from public.albums a
  where
    o.codigo = upper(trim(coalesce(p_codigo, '')))
    and o.status = 'ativo'
    and a.id = o.conteudo_id
    and a.status = 'published'
  returning a.slug into v_slug;

  return v_slug;
end;
$$;

revoke all on function public.resolver_objeto_nfc(text) from public;
grant execute on function public.resolver_objeto_nfc(text) to anon, authenticated;
