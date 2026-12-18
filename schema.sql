-- CADENA DE FAVORES — esquema inicial
-- Solo se guardan celdas geográficas aproximadas, nunca coordenadas exactas.
create table if not exists public.favor_zones (
  id bigint generated always as identity primary key,
  latitude numeric(5,2) not null,
  longitude numeric(5,2) not null,
  favor_count bigint not null default 0 check (favor_count >= 0),
  area_label text,
  updated_at timestamptz not null default now(),
  constraint favor_zones_lat_check check (latitude between -90 and 90),
  constraint favor_zones_lon_check check (longitude between -180 and 180),
  constraint favor_zones_cell_unique unique (latitude, longitude)
);

alter table public.favor_zones enable row level security;
-- El navegador solo puede leer agregados. No puede insertar, modificar ni borrar.
create policy "Public can read aggregated zones"
  on public.favor_zones for select to anon, authenticated using (true);

grant select on public.favor_zones to anon, authenticated;

create or replace function public.get_public_stats()
returns json
language sql
stable
security definer
set search_path = public
as $$
  select json_build_object(
    'total_favors', coalesce(sum(favor_count), 0),
    'total_zones', count(*)
  ) from public.favor_zones;
$$;
revoke all on function public.get_public_stats() from public;
grant execute on function public.get_public_stats() to anon, authenticated;

-- Necesario para recibir eventos de Realtime desde el navegador.
do $$ begin
  alter publication supabase_realtime add table public.favor_zones;
exception when duplicate_object then null;
when undefined_object then raise notice 'Activa la publicación supabase_realtime y añade public.favor_zones desde el panel de Supabase.';
end $$;

-- Incremento atómico: evita perder actualizaciones simultáneas.
create or replace function public.add_aggregated_favor(p_latitude numeric, p_longitude numeric)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_latitude < -90 or p_latitude > 90 or p_longitude < -180 or p_longitude > 180 then
    raise exception 'Invalid coordinates';
  end if;
  insert into public.favor_zones(latitude, longitude, favor_count, updated_at)
  values (round(p_latitude * 4) / 4, round(p_longitude * 4) / 4, 1, now())
  on conflict (latitude, longitude)
  do update set favor_count = public.favor_zones.favor_count + 1, updated_at = now();
end;
$$;
revoke all on function public.add_aggregated_favor(numeric, numeric) from public, anon, authenticated;
