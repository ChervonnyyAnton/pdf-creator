-- The fixed range and unique key enforce the per-owner quota even for direct API writes.
create table public.saved_templates (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
    slot smallint not null check (slot between 1 and 5),
    config jsonb not null,
    name text generated always as (config ->> 'name') stored not null,
    unique (owner_id, slot),
    unique (owner_id, name),
    check (length(btrim(name)) > 0),
    check (octet_length(config::text) <= 262144),
    check (coalesce(
        jsonb_typeof(config) = 'object'
        and (config - array['schemaVersion','name','filename','locale','page','margin',
            'fields','sections','toggles','table','customFields','layout']) = '{}'::jsonb
        and (not config ? 'schemaVersion' or config -> 'schemaVersion' = '1'::jsonb)
        and jsonb_typeof(config -> 'name') = 'string'
        and jsonb_typeof(config -> 'layout') = 'object'
        and ((config -> 'layout') - 'header' - 'body' - 'footer') = '{}'::jsonb
        and jsonb_typeof(config #> '{layout,header}') = 'array'
        and jsonb_typeof(config #> '{layout,body}') = 'array'
        and jsonb_typeof(config #> '{layout,footer}') = 'array'
        and (not config ? 'fields' or jsonb_typeof(config -> 'fields') = 'array')
        and (not config ? 'sections' or jsonb_typeof(config -> 'sections') = 'array')
        and not (config ?& array['fields', 'sections'])
        and (not config ? 'table' or jsonb_typeof(config #> '{table,columns}') = 'array')
        and (not config ? 'page' or jsonb_typeof(config -> 'page') = 'object')
        and (not config ? 'margin' or jsonb_typeof(config -> 'margin') = 'object')
        and (not config ? 'toggles' or jsonb_typeof(config -> 'toggles') = 'object')
        and (not config ? 'customFields' or jsonb_typeof(config -> 'customFields') = 'object')
        and (not config ? 'filename' or jsonb_typeof(config -> 'filename') = 'string')
        and (not config ? 'locale' or jsonb_typeof(config -> 'locale') = 'string'),
        false))
);

alter table public.saved_templates enable row level security;
revoke all on public.saved_templates from public, anon, authenticated;
grant select, delete, insert (slot, config), update (config)
    on public.saved_templates to authenticated;

create policy own_templates on public.saved_templates to authenticated
    using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create function public.save_template(template_config jsonb) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
    account uuid := auth.uid();
    result_id uuid;
    free_slot smallint;
begin
    if account is null then
        raise exception 'Sign in to save templates.' using errcode = '42501';
    end if;
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(account::text, 0));
    update public.saved_templates
        set config = template_config
        where owner_id = account and name = template_config ->> 'name'
        returning id into result_id;
    if found then
        return result_id;
    end if;
    select n into free_slot from pg_catalog.generate_series(1, 5) n
        where not exists (select 1 from public.saved_templates t where t.owner_id = account and t.slot = n)
        order by n limit 1;
    if free_slot is null then
        raise exception 'Your catalog holds five templates. Delete a template or save using an existing name.';
    end if;
    insert into public.saved_templates (slot, config) values (free_slot, template_config) returning id into result_id;
    return result_id;
end;
$$;
revoke all on function public.save_template(jsonb) from public, anon, authenticated;
grant execute on function public.save_template(jsonb) to authenticated;
