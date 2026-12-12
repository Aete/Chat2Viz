-- sensor_avg_by_period also returns coverage: the share (0..1) of the range
-- in which the sensor has data, counted in days (hours for ranges shorter
-- than a day). The app drops sensors below a minimum coverage, whose average
-- would otherwise lean toward the part of the range they did report (for a
-- year, the seasons they were running).
-- A new output column changes the return type, so the function is dropped
-- first. Clients that read only sensor_serial and avg_value keep working.

drop function if exists public.sensor_avg_by_period(text[], timestamptz, timestamptz, text);

create function public.sensor_avg_by_period(
  p_sensor_serials text[],
  p_start timestamptz,
  p_end   timestamptz,
  p_value text
)
returns table (sensor_serial text, avg_value double precision, source text, coverage double precision)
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
  cov_tbl text;
  cov_lo  timestamp;
  cov_hi  timestamp;
  units   double precision;  -- days or hours in the range
begin
  if p_value not in ('temperature', 'humidity', 'noise') then
    raise exception 'invalid p_value: %', p_value;
  end if;
  avg_col := p_value || '_avg';
  n_col   := p_value || '_n';

  -- Same table choice as 20261204_environment_aggregates.sql.
  if s = date_trunc('month', s) and e = date_trunc('month', e) then
    tbl := 'environment_monthly'; lo := s; hi := e;
  elsif s = date_trunc('day', s) and e = date_trunc('day', e) then
    tbl := 'environment_daily';   lo := s; hi := e;
  elsif e - s > interval '7 days' then
    tbl := 'environment_daily';   lo := date_trunc('day', s); hi := date_trunc('day', e) + interval '1 day';
  else
    tbl := 'environment_hourly';  lo := s; hi := e;
  end if;

  -- Coverage in days from the daily table, or in hours for short ranges.
  if tbl = 'environment_hourly' and e - s < interval '1 day' then
    cov_tbl := 'environment_hourly';
    cov_lo := date_trunc('hour', s);
    cov_hi := date_trunc('hour', e) + case when e = date_trunc('hour', e) then interval '0' else interval '1 hour' end;
    units := extract(epoch from cov_hi - cov_lo) / 3600;
  else
    cov_tbl := 'environment_daily';
    cov_lo := date_trunc('day', s);
    cov_hi := date_trunc('day', e) + case when e = date_trunc('day', e) then interval '0' else interval '1 day' end;
    units := extract(epoch from cov_hi - cov_lo) / 86400;
  end if;

  -- The bounds are cast to the period column's type (date in daily/monthly):
  -- a timestamp bound would keep period out of the index condition and read
  -- every year of the sensors' rows (statement timeout for anon).
  return query execute format(
    'select a.serial, a.avg_value, %3$L::text,
            least(1.0, coalesce(c.n, 0) / nullif($6, 0))::double precision
       from (select serial, (sum(%1$I * %2$I) / nullif(sum(%2$I), 0))::double precision as avg_value
               from public.%4$I
              where serial = any($1) and period >= $2::%6$s and period < $3::%6$s and %2$I > 0
              group by serial) a
       left join (select serial, count(*)::double precision as n
                    from public.%5$I
                   where serial = any($1) and period >= $4::%7$s and period < $5::%7$s and %2$I > 0
                   group by serial) c using (serial)',
    avg_col, n_col, replace(tbl, 'environment_', ''), tbl, cov_tbl,
    case when tbl = 'environment_hourly' then 'timestamp' else 'date' end,
    case when cov_tbl = 'environment_hourly' then 'timestamp' else 'date' end
  ) using p_sensor_serials, lo, hi, cov_lo, cov_hi, units;
end;
$$;

grant execute on function public.sensor_avg_by_period(text[], timestamptz, timestamptz, text) to anon, authenticated;
