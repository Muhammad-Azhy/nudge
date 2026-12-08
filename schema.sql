-- Run once in Supabase: SQL Editor -> paste -> Run.
drop policy if exists "space access" on items;
create table if not exists items (
  space text not null, kind text not null, id text not null,
  data jsonb not null default '{}', deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (space, kind, id)
);
alter table items enable row level security;  -- no policies: the table itself is closed to the public key

create or replace function nudge_pull(p_space text, p_since timestamptz)
returns setof items language sql security definer set search_path = public as $$
  select * from items where space = p_space and updated_at > p_since order by updated_at limit 1000
$$;

create or replace function nudge_push(p_space text, p_rows jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  for r in select * from jsonb_array_elements(p_rows) loop
    insert into items(space, kind, id, data, deleted)
    values (p_space, r->>'kind', r->>'id', coalesce(r->'data','{}'::jsonb), coalesce((r->>'deleted')::boolean,false))
    on conflict (space, kind, id) do update
      set data = excluded.data, deleted = excluded.deleted, updated_at = now()
      where coalesce((excluded.data->>'_m')::bigint,0) >= coalesce((items.data->>'_m')::bigint,0);
  end loop;
end $$;

revoke all on function nudge_pull(text, timestamptz) from public;
revoke all on function nudge_push(text, jsonb) from public;
grant execute on function nudge_pull(text, timestamptz) to anon;
grant execute on function nudge_push(text, jsonb) to anon;
