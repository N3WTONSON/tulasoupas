-- TuL'asOuPas : sauvegarde en ligne du classement de saison.
-- À coller UNE SEULE FOIS dans Supabase → SQL Editor → New query → Run.
create table if not exists public.tlop_saison (
  g text primary key check (length(g) = 64),
  d text not null check (length(d) < 4000000),
  rev integer not null default 1,
  maj timestamptz not null default now()
);
alter table public.tlop_saison enable row level security;
revoke all on table public.tlop_saison from anon, authenticated;

create or replace function public.tlop_lire(p_g text) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('d', t.d, 'rev', t.rev) from public.tlop_saison t where t.g = p_g
$$;

create or replace function public.tlop_ecrire(p_g text, p_d text, p_rev integer) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if p_rev = 0 then
    if (select count(*) from public.tlop_saison) >= 50 then return -1; end if;
    insert into public.tlop_saison (g, d) values (p_g, p_d) on conflict (g) do nothing;
    get diagnostics n = row_count;
    return n;
  end if;
  update public.tlop_saison t set d = p_d, rev = t.rev + 1, maj = now()
    where t.g = p_g and t.rev = p_rev returning t.rev into n;
  return coalesce(n, 0);
end $$;

revoke all on function public.tlop_lire(text) from public;
revoke all on function public.tlop_ecrire(text, text, integer) from public;
grant execute on function public.tlop_lire(text) to anon, authenticated;
grant execute on function public.tlop_ecrire(text, text, integer) to anon, authenticated;
notify pgrst, 'reload schema';
