-- Apply only to the isolated NOTAM-delta Supabase project during preview.
-- Public and authenticated roles have no data or function privileges.
create table public.notac_delta_state (
  singleton boolean primary key default true check (singleton),
  snapshot jsonb,
  lease_id uuid,
  lease_until timestamptz,
  next_allowed timestamptz not null default '-infinity',
  budget_month date not null default (date_trunc('month', now() at time zone 'UTC')::date),
  reserved integer not null default 0 check (reserved >= 0)
);

alter table public.notac_delta_state enable row level security;
revoke all on public.notac_delta_state from public, anon, authenticated;
grant select on public.notac_delta_state to service_role;
insert into public.notac_delta_state (singleton) values (true);

create function public.notac_delta_acquire(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  rowdata public.notac_delta_state%rowtype;
  current_month date := date_trunc('month', now() at time zone 'UTC')::date;
  month_spend integer;
  allowance integer;
begin
  select * into rowdata from public.notac_delta_state where singleton for update;
  if rowdata.next_allowed > now() or rowdata.lease_until > now() then
    return jsonb_build_object('reason', 'cooldown');
  end if;
  month_spend := case when rowdata.budget_month = current_month then rowdata.reserved else 0 end;
  allowance := least(100, 850 - month_spend);
  if allowance < 6 then return jsonb_build_object('reason', 'monthly_budget'); end if;
  update public.notac_delta_state set
    lease_id = p_id, lease_until = now() + interval '2 minutes',
    next_allowed = now() + interval '11 hours 55 minutes',
    budget_month = current_month, reserved = month_spend + allowance
    where singleton;
  return jsonb_build_object('snapshot', rowdata.snapshot, 'allowance', allowance);
end;
$$;

create function public.notac_delta_finish(p_id uuid, p_snapshot jsonb, p_allowance integer, p_spent integer)
returns boolean language sql security definer set search_path = '' as $$
  with write_result as (
    update public.notac_delta_state set
      snapshot = coalesce(p_snapshot, snapshot),
      lease_id = null, lease_until = null,
      reserved = greatest(0, reserved - greatest(0, p_allowance) + greatest(0, p_spent))
      where singleton and lease_id = p_id and lease_until >= now()
      returning 1
  ) select exists (select 1 from write_result);
$$;

revoke all on function public.notac_delta_acquire(uuid) from public, anon, authenticated;
revoke all on function public.notac_delta_finish(uuid,jsonb,integer,integer) from public, anon, authenticated;
grant execute on function public.notac_delta_acquire(uuid) to service_role;
grant execute on function public.notac_delta_finish(uuid,jsonb,integer,integer) to service_role;
