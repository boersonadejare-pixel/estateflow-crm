-- EstateFlow CRM: initial schema for Supabase (Postgres 15+).
-- Run once on an empty project. Amounts are in naira.

-- ---------- Types ----------
create type member_role        as enum ('admin', 'agent');
create type lead_status        as enum ('New', 'Contacted', 'Qualified', 'Nurturing', 'Converted', 'Lost');
create type lead_source        as enum ('Website', 'Referral', 'Instagram', 'Property Portal', 'Walk-in', 'WhatsApp');
create type contact_type       as enum ('Buyer', 'Seller', 'Landlord', 'Tenant', 'Investor');
create type property_type      as enum ('Apartment', 'Detached Duplex', 'Terrace', 'Penthouse', 'Commercial', 'Land');
create type property_status    as enum ('Available', 'Reserved', 'Sold', 'Let');
create type listing_kind       as enum ('Sale', 'Rent');
create type deal_stage         as enum ('New Opportunity', 'Qualified', 'Viewing Scheduled', 'Negotiation', 'Closed Won', 'Closed Lost');
create type appointment_type   as enum ('Viewing', 'Follow-up', 'Meeting', 'Call');
create type appointment_status as enum ('Scheduled', 'Completed', 'Cancelled');
create type task_priority      as enum ('High', 'Medium', 'Low');

-- ---------- Tables ----------
create table agencies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  email text, phone text, address text,
  commission_rate numeric(5,2) not null default 5 check (commission_rate between 0 and 100),
  stage_probability jsonb not null default '{"New Opportunity":10,"Qualified":30,"Viewing Scheduled":50,"Negotiation":75}',
  created_at timestamptz not null default now()
);

-- A member is a person on the team. user_id stays empty until they accept their invitation.
create table members (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references agencies on delete cascade,
  user_id uuid unique references auth.users on delete set null,
  role member_role not null default 'agent',
  full_name text not null,
  job_title text, email text not null, phone text, coverage_area text,
  annual_target numeric(15,0) not null default 0 check (annual_target >= 0),
  active boolean not null default true,
  email_alerts boolean not null default true,
  task_reminders boolean not null default true,
  weekly_digest boolean not null default false,
  joined_on date not null default current_date,
  unique (agency_id, id),
  unique (agency_id, email)
);

-- Composite foreign keys (agency_id, x_id) stop a row pointing at another agency's record.
create table contacts (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references agencies on delete cascade,
  member_id uuid not null,
  type contact_type not null default 'Buyer',
  full_name text not null, email text, phone text, company text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (agency_id, id),
  foreign key (agency_id, member_id) references members (agency_id, id)
);

create table leads (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references agencies on delete cascade,
  member_id uuid not null,
  contact_id uuid,                       -- set when the lead converts
  full_name text not null, email text, phone text,
  source lead_source not null,
  status lead_status not null default 'New',
  interest property_type,
  budget numeric(15,0) check (budget >= 0),
  preferred_area text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (agency_id, id),
  foreign key (agency_id, member_id) references members (agency_id, id),
  foreign key (agency_id, contact_id) references contacts (agency_id, id) on delete set null (contact_id),
  check (email is not null or phone is not null)
);

create table lead_notes (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null,
  lead_id uuid not null,
  author_id uuid,
  body text not null check (length(trim(body)) > 0),
  created_at timestamptz not null default now(),
  foreign key (agency_id, lead_id) references leads (agency_id, id) on delete cascade,
  foreign key (agency_id, author_id) references members (agency_id, id) on delete set null (author_id)
);

create table properties (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references agencies on delete cascade,
  member_id uuid not null,
  owner_contact_id uuid,
  title text not null, location text not null, description text,
  type property_type not null,
  listing listing_kind not null default 'Sale',
  status property_status not null default 'Available',
  price numeric(15,0) not null check (price >= 0),
  bedrooms smallint not null default 0 check (bedrooms >= 0),
  bathrooms smallint not null default 0 check (bathrooms >= 0),
  area_sqm numeric(10,1) check (area_sqm > 0),
  image_paths text[] not null default '{}',   -- paths in Supabase Storage
  views integer not null default 0,
  enquiries integer not null default 0,
  listed_at timestamptz not null default now(),
  unique (agency_id, id),
  foreign key (agency_id, member_id) references members (agency_id, id),
  foreign key (agency_id, owner_contact_id) references contacts (agency_id, id) on delete set null (owner_contact_id)
);

create table deals (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references agencies on delete cascade,
  member_id uuid not null,
  contact_id uuid not null,
  property_id uuid not null,
  value numeric(15,0) not null check (value >= 0),
  stage deal_stage not null default 'New Opportunity',
  expected_close date,
  closed_at timestamptz,                 -- maintained by trigger
  created_at timestamptz not null default now(),
  unique (agency_id, id),
  foreign key (agency_id, member_id) references members (agency_id, id),
  foreign key (agency_id, contact_id) references contacts (agency_id, id),
  foreign key (agency_id, property_id) references properties (agency_id, id)
);

create table deal_stage_history (
  id bigint generated always as identity primary key,
  agency_id uuid not null,
  deal_id uuid not null,
  from_stage deal_stage,
  to_stage deal_stage not null,
  changed_by uuid,
  changed_at timestamptz not null default now(),
  foreign key (agency_id, deal_id) references deals (agency_id, id) on delete cascade
);

create table appointments (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references agencies on delete cascade,
  member_id uuid not null,
  contact_id uuid, lead_id uuid, property_id uuid,
  type appointment_type not null,
  status appointment_status not null default 'Scheduled',
  title text not null, notes text,
  starts_at timestamptz not null,
  duration_minutes smallint not null default 60 check (duration_minutes > 0),
  foreign key (agency_id, member_id) references members (agency_id, id),
  foreign key (agency_id, contact_id) references contacts (agency_id, id) on delete cascade,
  foreign key (agency_id, lead_id) references leads (agency_id, id) on delete cascade,
  foreign key (agency_id, property_id) references properties (agency_id, id) on delete set null (property_id),
  check (num_nonnulls(contact_id, lead_id) = 1)   -- every appointment is with exactly one person
);

create table tasks (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references agencies on delete cascade,
  member_id uuid not null,
  deal_id uuid, property_id uuid,
  title text not null,
  priority task_priority not null default 'Medium',
  due_on date not null,
  completed_at timestamptz,
  foreign key (agency_id, member_id) references members (agency_id, id),
  foreign key (agency_id, deal_id) references deals (agency_id, id) on delete set null (deal_id),
  foreign key (agency_id, property_id) references properties (agency_id, id) on delete set null (property_id)
);

create table activities (
  id bigint generated always as identity primary key,
  agency_id uuid not null references agencies on delete cascade,
  member_id uuid,                        -- whose record it concerns; controls visibility
  kind text not null,
  summary text not null,
  created_at timestamptz not null default now()
);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null,
  member_id uuid not null,
  title text not null, body text, link text,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (agency_id, member_id) references members (agency_id, id) on delete cascade
);

-- ---------- Indexes ----------
create index on leads (agency_id, member_id, created_at desc);
create index on leads (agency_id, status);
create index on contacts (agency_id, member_id);
create index on properties (agency_id, status);
create index on deals (agency_id, member_id, stage);
create index on deals (agency_id, closed_at) where closed_at is not null;
create index on appointments (agency_id, member_id, starts_at);
create index on tasks (agency_id, member_id, due_on) where completed_at is null;
create index on activities (agency_id, created_at desc);
create index on notifications (member_id, created_at desc);
create index on lead_notes (lead_id);
create index on deal_stage_history (deal_id);

-- ---------- Identity helpers ----------
create schema if not exists private;

create function private.agency_id() returns uuid language sql stable security definer set search_path = '' as
$$ select agency_id from public.members where user_id = auth.uid() and active $$;
create function private.member_id() returns uuid language sql stable security definer set search_path = '' as
$$ select id from public.members where user_id = auth.uid() and active $$;
create function private.is_admin() returns boolean language sql stable security definer set search_path = '' as
$$ select coalesce((select role = 'admin' from public.members where user_id = auth.uid() and active), false) $$;

grant usage on schema private to authenticated;

-- ---------- Triggers ----------
create function private.touch_updated_at() returns trigger language plpgsql set search_path = '' as
$$ begin new.updated_at := now(); return new; end $$;
create trigger leads_touch before update on leads for each row execute function private.touch_updated_at();

create function private.set_closed_at() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.stage in ('Closed Won', 'Closed Lost') then
    if tg_op = 'INSERT' then new.closed_at := coalesce(new.closed_at, now());
    elsif old.stage is distinct from new.stage then new.closed_at := now();
    end if;
  else new.closed_at := null;
  end if;
  return new;
end $$;
create trigger deals_closed_at before insert or update on deals for each row execute function private.set_closed_at();

create function private.log_deal_stage() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.stage = new.stage then return new; end if;
  insert into public.deal_stage_history (agency_id, deal_id, from_stage, to_stage, changed_by)
  values (new.agency_id, new.id, case when tg_op = 'UPDATE' then old.stage end, new.stage, private.member_id());
  insert into public.activities (agency_id, member_id, kind, summary)
  select new.agency_id, new.member_id, 'deal', c.full_name || ' moved to ' || new.stage
  from public.contacts c where c.id = new.contact_id;
  return new;
end $$;
create trigger deals_log after insert or update of stage on deals for each row execute function private.log_deal_stage();

create function private.on_new_lead() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.activities (agency_id, member_id, kind, summary)
  values (new.agency_id, new.member_id, 'lead', 'New ' || new.source || ' lead: ' || new.full_name);
  if new.member_id is distinct from private.member_id() then
    insert into public.notifications (agency_id, member_id, title, body, link)
    values (new.agency_id, new.member_id, 'New lead assigned', new.full_name || ' via ' || new.source, 'leads-' || new.id);
  end if;
  return new;
end $$;
create trigger leads_new after insert on leads for each row execute function private.on_new_lead();

-- ---------- Lead conversion (one transaction, respects row security) ----------
create function convert_lead(p_lead_id uuid) returns uuid language plpgsql security invoker set search_path = '' as $$
declare l public.leads; v_contact uuid;
begin
  select * into l from public.leads where id = p_lead_id for update;
  if not found then raise exception 'Lead not found'; end if;
  v_contact := l.contact_id;
  if v_contact is null then
    insert into public.contacts (agency_id, member_id, full_name, email, phone)
    values (l.agency_id, l.member_id, l.full_name, l.email, l.phone) returning id into v_contact;
  end if;
  update public.leads set status = 'Converted', contact_id = v_contact where id = l.id;
  return v_contact;
end $$;

-- ---------- Row level security ----------
alter table agencies            enable row level security;
alter table members             enable row level security;
alter table contacts            enable row level security;
alter table leads               enable row level security;
alter table lead_notes          enable row level security;
alter table properties          enable row level security;
alter table deals               enable row level security;
alter table deal_stage_history  enable row level security;
alter table appointments        enable row level security;
alter table tasks               enable row level security;
alter table activities          enable row level security;
alter table notifications       enable row level security;

create policy read_own_agency on agencies for select to authenticated using (id = private.agency_id());
create policy admin_updates on agencies for update to authenticated
  using (id = private.agency_id() and private.is_admin()) with check (id = private.agency_id() and private.is_admin());

create policy team_reads on members for select to authenticated using (agency_id = private.agency_id());
create policy admin_writes on members for all to authenticated
  using (agency_id = private.agency_id() and private.is_admin())
  with check (agency_id = private.agency_id() and private.is_admin());

-- Records owned by one agent: the owner or an administrator.
do $$
declare t text;
begin
  foreach t in array array['contacts', 'leads', 'deals', 'appointments', 'tasks'] loop
    execute format($f$
      create policy own_or_admin on %I for all to authenticated
      using (agency_id = private.agency_id() and (member_id = private.member_id() or private.is_admin()))
      with check (agency_id = private.agency_id() and (member_id = private.member_id() or private.is_admin()))
    $f$, t);
  end loop;
end $$;

-- Child rows follow their parent: the subquery is itself filtered by the parent's policy.
create policy read_with_lead on lead_notes for select to authenticated
  using (exists (select 1 from leads l where l.id = lead_id));
create policy add_with_lead on lead_notes for insert to authenticated
  with check (agency_id = private.agency_id() and author_id = private.member_id()
              and exists (select 1 from leads l where l.id = lead_id));
create policy read_with_deal on deal_stage_history for select to authenticated
  using (exists (select 1 from deals d where d.id = deal_id));

-- Properties are shared inventory: everyone reads, the assigned agent edits, admins do anything.
create policy team_reads on properties for select to authenticated using (agency_id = private.agency_id());
create policy agent_adds on properties for insert to authenticated
  with check (agency_id = private.agency_id() and (member_id = private.member_id() or private.is_admin()));
create policy agent_edits on properties for update to authenticated
  using (agency_id = private.agency_id() and (member_id = private.member_id() or private.is_admin()))
  with check (agency_id = private.agency_id() and (member_id = private.member_id() or private.is_admin()));
create policy admin_deletes on properties for delete to authenticated
  using (agency_id = private.agency_id() and private.is_admin());

-- The feed and notifications are written by triggers only.
create policy read_feed on activities for select to authenticated
  using (agency_id = private.agency_id() and (member_id = private.member_id() or private.is_admin()));
create policy read_own on notifications for select to authenticated using (member_id = private.member_id());
create policy mark_read on notifications for update to authenticated
  using (member_id = private.member_id()) with check (member_id = private.member_id());

-- Members may change only their own notification preferences (row security can't limit columns).
create function set_my_preferences(p_email_alerts boolean, p_task_reminders boolean, p_weekly_digest boolean)
returns void language sql security definer set search_path = '' as $$
  update public.members set email_alerts = p_email_alerts, task_reminders = p_task_reminders, weekly_digest = p_weekly_digest
  where user_id = auth.uid() and active
$$;

-- ---------- Privileges ----------
revoke all on all tables in schema public from anon;
revoke all on all tables in schema public from authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke update on notifications from authenticated;
grant update (read_at) on notifications to authenticated;
revoke execute on function convert_lead(uuid), set_my_preferences(boolean, boolean, boolean) from public, anon;
grant execute on function convert_lead(uuid), set_my_preferences(boolean, boolean, boolean) to authenticated;
