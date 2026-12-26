\set ON_ERROR_STOP on
-- Two agencies; agency A has an admin and two agents.
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-000000000002'), ('00000000-0000-0000-0000-00000000000b');
insert into agencies (id, name) values ('a0000000-0000-0000-0000-000000000000', 'A'), ('b0000000-0000-0000-0000-000000000000', 'B');
insert into members (id, agency_id, user_id, role, full_name, email) values
 ('a1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-00000000000a', 'admin', 'Admin A', 'a@a.ng'),
 ('a2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000001', 'agent', 'Agent One', '1@a.ng'),
 ('a3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000002', 'agent', 'Agent Two', '2@a.ng'),
 ('b1000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-00000000000b', 'admin', 'Admin B', 'b@b.ng');

create function check_that(ok boolean, label text) returns void language plpgsql as
$$ begin if not coalesce(ok, false) then raise exception 'FAIL: %', label; end if; raise notice 'pass: %', label; end $$;
create function must_fail(q text, label text) returns void language plpgsql as
$$ begin execute q; raise exception 'UNEXPECTED SUCCESS: %', label;
   exception when others then if sqlerrm like 'UNEXPECTED%' then raise; end if; raise notice 'pass: % (%)', label, sqlstate; end $$;

set role authenticated;
-- Agent One
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
insert into leads (id, agency_id, member_id, full_name, phone, source) values
 ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'a2000000-0000-0000-0000-000000000000', 'Lead One', '080', 'Website');
insert into properties (id, agency_id, member_id, title, location, type, price) values
 ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'a2000000-0000-0000-0000-000000000000', 'Flat', 'Ikoyi', 'Apartment', 100);
select convert_lead('c1000000-0000-0000-0000-000000000000') as contact \gset
select check_that((select status = 'Converted' and contact_id = :'contact' from leads), 'convert_lead creates a linked contact');
insert into deals (id, agency_id, member_id, contact_id, property_id, value) values
 ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'a2000000-0000-0000-0000-000000000000', :'contact', 'd1000000-0000-0000-0000-000000000000', 100);
update deals set stage = 'Closed Won';
select check_that((select closed_at is not null from deals), 'closing a deal stamps closed_at');
select check_that((select count(*) = 2 from deal_stage_history), 'stage changes are recorded');
select must_fail($$insert into leads (agency_id, member_id, full_name, phone, source) values ('a0000000-0000-0000-0000-000000000000','a3000000-0000-0000-0000-000000000000','X','1','Website')$$, 'agent cannot create a lead for a colleague');
select must_fail($$update leads set member_id = 'a3000000-0000-0000-0000-000000000000'$$, 'agent cannot hand a lead to a colleague');
update members set role = 'admin';
select check_that((select count(*) = 1 from members where role = 'admin'), 'agent cannot promote themselves');

-- Agent Two
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
select check_that((select count(*) = 0 from leads) and (select count(*) = 0 from deals) and (select count(*) = 0 from contacts), 'agent cannot see a colleague''s leads, deals or contacts');
select check_that((select count(*) = 1 from properties), 'agent sees all agency properties');
update properties set price = 1;
select check_that((select price = 100 from properties), 'agent cannot edit a colleague''s listing');

-- Admin A
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select check_that((select count(*) = 1 from leads) and (select count(*) = 1 from deals), 'admin sees the whole agency');

-- Admin B
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select check_that((select count(*) = 0 from leads) and (select count(*) = 0 from properties) and (select count(*) = 1 from agencies) and (select count(*) = 1 from members), 'another agency sees nothing of A');
select must_fail($$insert into tasks (agency_id, member_id, property_id, title, due_on) values ('b0000000-0000-0000-0000-000000000000','b1000000-0000-0000-0000-000000000000','d1000000-0000-0000-0000-000000000000','x',current_date)$$, 'cannot link to another agency''s property');

reset role;
set role anon;
select must_fail('select * from leads', 'signed-out visitors have no access');
