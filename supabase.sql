-- ============================================================
-- IMPERIO DE BLOQUES · FASE 1: CUENTAS PRIVADAS
-- Ejecutar completo en Supabase > SQL Editor > Run
-- ============================================================

create extension if not exists pgcrypto;

-- Perfil publico: lo que otros jugadores podran ver en ranking y mapa.
-- No guarda recursos, tropas ni estado privado.
create table if not exists public.player_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null check (username ~ '^[A-Za-z0-9_]{3,24}$'),
  governor text not null check (char_length(governor) between 2 and 40),
  civ text not null,
  power bigint not null default 0,
  castle_level int not null default 1,
  dragon_stage int not null default 0,
  capital_x int not null,
  capital_y int not null,
  hero_name text not null default 'Heroe sin nombre',
  hero_level int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists player_profiles_username_lower_idx
  on public.player_profiles (lower(username));
create unique index if not exists player_profiles_capital_idx
  on public.player_profiles (capital_x, capital_y);
create index if not exists player_profiles_power_idx
  on public.player_profiles (power desc);

-- Estado privado: recursos, tropas, edificios, ciudades y reportes.
-- Solo el dueno autenticado puede leerlo o cambiarlo.
create table if not exists public.player_states (
  player_id uuid primary key references public.player_profiles(id) on delete cascade,
  state jsonb not null,
  updated_at timestamptz not null default now()
);

-- Historial de batallas. En la fase 2 se usara para PvP real.
create table if not exists public.battles (
  id bigint generated always as identity primary key,
  attacker_id uuid references public.player_profiles(id) on delete set null,
  defender_id uuid references public.player_profiles(id) on delete set null,
  attacker text not null default '',
  defender text not null default '',
  x int not null default 0,
  y int not null default 0,
  result text not null default '',
  loot jsonb not null default '{}'::jsonb,
  losses jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.player_profiles enable row level security;
alter table public.player_states enable row level security;
alter table public.battles enable row level security;

grant select on public.player_profiles to anon, authenticated;
grant insert, update on public.player_profiles to authenticated;
grant select, insert, update on public.player_states to authenticated;
grant select, insert on public.battles to authenticated;
grant usage, select on sequence public.battles_id_seq to authenticated;

drop policy if exists "perfiles lectura publica" on public.player_profiles;
create policy "perfiles lectura publica"
  on public.player_profiles for select
  to anon, authenticated
  using (true);

drop policy if exists "perfil crear propio" on public.player_profiles;
create policy "perfil crear propio"
  on public.player_profiles for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "perfil actualizar propio" on public.player_profiles;
create policy "perfil actualizar propio"
  on public.player_profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "estado leer propio" on public.player_states;
create policy "estado leer propio"
  on public.player_states for select
  to authenticated
  using (auth.uid() = player_id);

drop policy if exists "estado crear propio" on public.player_states;
create policy "estado crear propio"
  on public.player_states for insert
  to authenticated
  with check (auth.uid() = player_id);

drop policy if exists "estado actualizar propio" on public.player_states;
create policy "estado actualizar propio"
  on public.player_states for update
  to authenticated
  using (auth.uid() = player_id)
  with check (auth.uid() = player_id);

drop policy if exists "batallas leer autenticados" on public.battles;
create policy "batallas leer autenticados"
  on public.battles for select
  to authenticated
  using (true);

drop policy if exists "batallas crear propias" on public.battles;
create policy "batallas crear propias"
  on public.battles for insert
  to authenticated
  with check (auth.uid() = attacker_id);

-- Cerrar el antiguo guardado compartido. No se borran los datos viejos,
-- pero ya nadie podra leerlos ni cambiarlos desde el navegador.
do $$
begin
  if to_regclass('public.game_records') is not null then
    execute 'drop policy if exists "game_records lectura" on public.game_records';
    execute 'drop policy if exists "game_records crear" on public.game_records';
    execute 'drop policy if exists "game_records actualizar" on public.game_records';
    execute 'revoke all on public.game_records from anon, authenticated';
  end if;
end $$;
