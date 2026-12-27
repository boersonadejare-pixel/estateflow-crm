-- Website lead capture: external websites send enquiries into one agency's leads.
-- Run once, after 0001 and 0002. It only adds things; existing records are not changed.

begin;

-- 1 to 10 origins such as https://example.com or http://localhost:5173 (no path, lower case).
create function private.valid_origins(o text[]) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(array_length(o, 1), 0) between 1 and 10
     and not exists (select 1 from unnest(o) x
                     where x is null or x !~ '^https?://[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?(:[0-9]{1,5})?$')
$$;

create table public.website_integrations (
  id                uuid primary key default gen_random_uuid(),
  agency_id         uuid not null references public.agencies(id) on delete cascade,
  name              text not null check (char_length(btrim(name)) between 2 and 80),
  allowed_origins   text[] not null check (private.valid_origins(allowed_origins)),
  default_member_id uuid not null,
  key_hash          text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),  -- SHA-256 of the key
  key_prefix        text not null check (char_length(key_prefix) between 4 and 16),
  active            boolean not null default true,
  is_demo           boolean not null default false,   -- leads from it are marked as test enquiries
  created_at        timestamptz not null default now(),
  created_by        uuid not null,
  revoked_at        timestamptz,
  unique (agency_id, id),
  foreign key (agency_id, default_member_id) references public.members (agency_id, id),
  foreign key (agency_id, created_by) references public.members (agency_id, id),
  check (revoked_at is null or not active)            -- a revoked key can never be switched back on
);
create index website_integrations_agency_idx on public.website_integrations (agency_id, created_at desc);
create index website_integrations_member_idx on public.website_integrations (agency_id, default_member_id);

-- The receiving agent must be an active member whenever one is chosen.
create function private.check_integration_member() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.members m
                 where m.id = new.default_member_id and m.agency_id = new.agency_id and m.active) then
    raise exception 'The receiving agent must be an active member of this agency' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger website_integrations_member before insert or update of default_member_id, agency_id
  on public.website_integrations for each row execute function private.check_integration_member();

-- Which website a lead came from. Null for every lead added inside the CRM.
alter table public.leads
  add column website_integration_id uuid,
  add column is_test boolean not null default false,
  add constraint leads_website_integration_fk
    foreign key (agency_id, website_integration_id) references public.website_integrations (agency_id, id);
create index leads_website_integration_idx on public.leads (website_integration_id) where website_integration_id is not null;

-- Only the submission function sets these two columns; signed-in users cannot fake or remove them.
create function private.protect_lead_origin() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    if tg_op = 'INSERT' then
      new.website_integration_id := null;
      new.is_test := false;
    else
      new.website_integration_id := old.website_integration_id;
      new.is_test := old.is_test;
    end if;
  end if;
  return new;
end $$;
create trigger leads_protect_origin before insert or update on public.leads
  for each row execute function private.protect_lead_origin();

-- The existing new-lead trigger now says when an enquiry is a test.
create or replace function private.on_new_lead() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.activities (agency_id, member_id, kind, summary)
  values (new.agency_id, new.member_id, 'lead', 'New ' || new.source || case when new.is_test then ' TEST' else '' end || ' lead: ' || new.full_name);
  if new.member_id is distinct from private.member_id() then
    insert into public.notifications (agency_id, member_id, title, body, link)
    values (new.agency_id, new.member_id, case when new.is_test then 'Test enquiry assigned' else 'New lead assigned' end,
            new.full_name || ' via ' || new.source, 'leads-' || new.id);
  end if;
  return new;
end $$;

-- Recent accepted submissions, for rate limiting and repeat detection. Holds hashes, not visitor details.
create table private.website_submissions (
  id             bigint generated always as identity primary key,
  integration_id uuid not null references public.website_integrations(id) on delete cascade,
  ip_hash        text not null,
  fingerprint    text not null,
  created_at     timestamptz not null default now()
);
create index website_submissions_recent_idx on private.website_submissions (integration_id, created_at desc);

-- Everything that decides whether an enquiry is accepted happens here, in one transaction.
-- The agency and agent come from the integration row; the caller cannot supply either.
create function public.submit_website_lead(
  p_key_hash text, p_origin text, p_name text, p_email text, p_phone text, p_message text,
  p_interest text, p_location text, p_budget numeric, p_ip_hash text, p_fingerprint text
) returns text language plpgsql security definer set search_path = '' as $$
declare i public.website_integrations; v_lead uuid;
begin
  select * into i from public.website_integrations where key_hash = p_key_hash;
  if not found then return 'invalid_key'; end if;
  if not i.active or i.revoked_at is not null then return 'inactive'; end if;
  if p_origin is null or not (lower(p_origin) = any (i.allowed_origins)) then return 'origin'; end if;
  if not exists (select 1 from public.members m
                 where m.id = i.default_member_id and m.agency_id = i.agency_id and m.active) then
    return 'agent';
  end if;

  -- One submission at a time per website, so simultaneous requests cannot slip past the limits.
  perform pg_advisory_xact_lock(hashtextextended(i.id::text, 0));
  delete from private.website_submissions where integration_id = i.id and created_at < now() - interval '2 days';

  if exists (select 1 from private.website_submissions
             where integration_id = i.id and fingerprint = p_fingerprint and created_at > now() - interval '10 minutes') then
    return 'duplicate';
  end if;
  if (select count(*) from private.website_submissions
        where integration_id = i.id and ip_hash = p_ip_hash and created_at > now() - interval '10 minutes') >= 5
     -- A daily allowance per visitor, so one address cannot use up the whole website's quota.
     or (select count(*) from private.website_submissions
        where integration_id = i.id and ip_hash = p_ip_hash and created_at > now() - interval '1 day') >= 20
     or (select count(*) from private.website_submissions
        where integration_id = i.id and created_at > now() - interval '1 hour') >= 60
     or (select count(*) from private.website_submissions
        where integration_id = i.id and created_at > now() - interval '1 day') >= 300 then
    return 'rate_limited';
  end if;

  insert into public.leads (agency_id, member_id, full_name, email, phone, source, status, interest, budget, preferred_area, website_integration_id, is_test)
  values (i.agency_id, i.default_member_id, p_name, p_email, p_phone, 'Website', 'New',
          p_interest::public.property_type, p_budget, p_location, i.id, i.is_demo)
  returning id into v_lead;

  insert into public.lead_notes (agency_id, lead_id, body)
  values (i.agency_id, v_lead,
          case when i.is_demo then 'TEST enquiry, not from a real customer. ' else '' end
          || 'Website form "' || i.name || '": ' || coalesce(p_message, '(no message)'));

  insert into private.website_submissions (integration_id, ip_hash, fingerprint) values (i.id, p_ip_hash, p_fingerprint);
  return 'ok';
end $$;

-- ---------- Access ----------
alter table public.website_integrations enable row level security;
alter table private.website_submissions enable row level security;  -- no policies: nobody reads it directly

create policy admins_read on public.website_integrations for select to authenticated
  using (agency_id = private.agency_id() and private.is_admin());
create policy admins_edit on public.website_integrations for update to authenticated
  using (agency_id = private.agency_id() and private.is_admin())
  with check (agency_id = private.agency_id() and private.is_admin());

revoke all on public.website_integrations from public, anon, authenticated;
-- key_hash is left out, so the browser can never read it. Creating and revoking go through the server function.
grant select (id, agency_id, name, allowed_origins, default_member_id, key_prefix, active, is_demo, created_at, created_by, revoked_at)
  on public.website_integrations to authenticated;
grant update (name, allowed_origins, default_member_id, active) on public.website_integrations to authenticated;
grant select, insert, update on public.website_integrations to service_role;

revoke execute on function public.submit_website_lead(text, text, text, text, text, text, text, text, numeric, text, text) from public, anon, authenticated;
grant execute on function public.submit_website_lead(text, text, text, text, text, text, text, text, numeric, text, text) to service_role;
grant usage on schema private to service_role;
grant execute on function private.valid_origins(text[]) to authenticated, service_role;

commit;
