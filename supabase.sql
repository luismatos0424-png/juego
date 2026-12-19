-- Imperio de Bloques: tabla de guardado compartido
create extension if not exists pgcrypto;

create table if not exists public.game_records (
  id text primary key default gen_random_uuid()::text,
  collection text not null check (collection in ('gobernantes', 'batallas')),
  value jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists game_records_collection_idx
  on public.game_records (collection, created_at);

alter table public.game_records enable row level security;

grant select, insert, update on public.game_records to anon, authenticated;

drop policy if exists "game_records lectura" on public.game_records;
create policy "game_records lectura"
  on public.game_records for select
  to anon, authenticated
  using (true);

drop policy if exists "game_records crear" on public.game_records;
create policy "game_records crear"
  on public.game_records for insert
  to anon, authenticated
  with check (collection in ('gobernantes', 'batallas'));

drop policy if exists "game_records actualizar" on public.game_records;
create policy "game_records actualizar"
  on public.game_records for update
  to anon, authenticated
  using (collection in ('gobernantes', 'batallas'))
  with check (collection in ('gobernantes', 'batallas'));

-- Aviso: es un reino compartido de demostracion.
-- Quien tenga el enlace puede ver y continuar gobernantes.
-- Para cuentas privadas con contrasena hay que activar Supabase Auth
-- y cambiar estas politicas por usuario autenticado.
