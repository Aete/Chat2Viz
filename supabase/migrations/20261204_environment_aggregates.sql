-- FR-001 REQ-DATA-05 (B) + REQ-DATA-06
-- New tables built by pipeline/build_environment_tables.py (AM/PM restored,
-- invalid values removed) and one RPC that picks the table by the range.
-- The old table and the old RPC environment_avg_by_sensors are not changed;
-- the app falls back to the old RPC until this one exists.

create table if not exists public.environment_hourly (
  serial          text      not null,
  period          timestamp not null,  -- Korea local wall-clock hour
  temperature_avg real, temperature_n integer not null default 0,
  humidity_avg    real, humidity_n    integer not null default 0,
  noise_avg       real, noise_n       integer not null default 0,
  primary key (serial, period)
);

create table if not exists public.environment_daily (
  serial          text not null,
  period          date not null,
  temperature_avg real, temperature_n integer not null default 0,
  humidity_avg    real, humidity_n    integer not null default 0,
  noise_avg       real, noise_n       integer not null default 0,
  primary key (serial, period)
);

create table if not exists public.environment_monthly (
  serial          text not null,
  period          date not null,  -- first day of the month
  temperature_avg real, temperature_n integer not null default 0,
  humidity_avg    real, humidity_n    integer not null default 0,
  noise_avg       real, noise_n       integer not null default 0,
  primary key (serial, period)
);

-- Read-only public data. Safe to run again: policies are dropped first.
drop policy if exists "public read" on public.environment_hourly;
drop policy if exists "public read" on public.environment_daily;
drop policy if exists "public read" on public.environment_monthly;
alter table public.environment_hourly  enable row level security;
alter table public.environment_daily   enable row level security;
alter table public.environment_monthly enable row level security;
create policy "public read" on public.environment_hourly  for select using (true);
create policy "public read" on public.environment_daily   for select using (true);
create policy "public read" on public.environment_monthly for select using (true);

-- The app sends local wall-clock times with a "Z" suffix (see Chat.tsx
-- normalizeDateTimeInput), so "at time zone 'UTC'" gives back the wall clock.
--   start and end on the 1st of a month at 00:00 -> monthly table
--   start and end at 00:00                       -> daily table
--   range longer than 7 days                     -> daily table (rounded to whole days)
--   otherwise                                    -> hourly table
-- Averages are weighted by the sample count n.
-- Dropped first so this file can run again after 20261212 changed the
-- return type (load_environment_tables.py --migrate runs every file).
drop function if exists public.sensor_avg_by_period(text[], timestamptz, timestamptz, text);
create function public.sensor_avg_by_period(
  p_sensor_serials text[],
  p_start timestamptz,
  p_end   timestamptz,
  p_value text
)
returns table (sensor_serial text, avg_value double precision, source text)
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  s timestamp := p_start at time zone 'UTC';
  e timestamp := p_end   at time zone 'UTC';
  avg_col text;
  n_col   text;
  tbl     text;
  lo      timestamp;
  hi      timestamp;
begin
  if p_value not in ('temperature', 'humidity', 'noise') then
    raise exception 'invalid p_value: %', p_value;
  end if;
  avg_col := p_value || '_avg';
  n_col   := p_value || '_n';

  if s = date_trunc('month', s) and e = date_trunc('month', e) then
    tbl := 'environment_monthly'; lo := s; hi := e;
  elsif s = date_trunc('day', s) and e = date_trunc('day', e) then
    tbl := 'environment_daily';   lo := s; hi := e;
  elsif e - s > interval '7 days' then
    tbl := 'environment_daily';   lo := date_trunc('day', s); hi := date_trunc('day', e) + interval '1 day';
  else
    tbl := 'environment_hourly';  lo := s; hi := e;
  end if;

  return query execute format(
    'select serial, (sum(%1$I * %2$I) / nullif(sum(%2$I), 0))::double precision, %3$L::text
       from public.%4$I
      where serial = any($1) and period >= $2 and period < $3 and %2$I > 0
      group by serial',
    avg_col, n_col, replace(tbl, 'environment_', ''), tbl
  ) using p_sensor_serials, lo, hi;
end;
$$;

grant execute on function public.sensor_avg_by_period(text[], timestamptz, timestamptz, text) to anon, authenticated;
