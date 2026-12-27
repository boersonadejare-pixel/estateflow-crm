-- Database rules for website lead capture. Run on a throwaway Postgres after
-- local_auth_stub.sql and migrations 0001-0003, as a superuser. Never run on Supabase.
\set ON_ERROR_STOP on
grant usage on schema public, private to service_role;
grant all on all tables in schema public to service_role;
grant execute on function public.submit_website_lead(text,text,text,text,text,text,text,text,numeric,text,text), private.valid_origins(text[]) to service_role;

insert into auth.users values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-000000000001'), ('00000000-0000-0000-0000-00000000000b');
insert into agencies (id, name) values ('a0000000-0000-0000-0000-000000000000', 'A'), ('b0000000-0000-0000-0000-000000000000', 'B');
insert into members (id, agency_id, user_id, role, full_name, email, active) values
 ('a1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-00000000000a', 'admin', 'Admin A', 'a@a.ng', true),
 ('a2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000001', 'agent', 'Agent A', '1@a.ng', true),
 ('a9000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', null, 'agent', 'Gone', '9@a.ng', false),
 ('b1000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-00000000000b', 'admin', 'Admin B', 'b@b.ng', true);

create function check_that(ok boolean, label text) returns void language plpgsql as
$$ begin if not coalesce(ok, false) then raise exception 'FAIL: %', label; end if; raise notice 'pass: %', label; end $$;
create function must_fail(q text, label text) returns void language plpgsql as
$$ begin execute q; raise exception 'UNEXPECTED SUCCESS: %', label;
   exception when others then if sqlerrm like 'UNEXPECTED%' then raise; end if; raise notice 'pass: % (%)', label, sqlstate; end $$;
create function send(key text, origin text, fp text, ip text default 'ip1') returns text language sql as
$$ select public.submit_website_lead(repeat(key, 64), origin, 'Ada Obi', 'ada@example.com', null, 'Hello', 'Apartment', 'Ikoyi', 5000000, ip, fp) $$;

insert into website_integrations (id, agency_id, name, allowed_origins, default_member_id, key_hash, key_prefix, is_demo, created_by) values
 ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Site A', '{https://a.example}', 'a2000000-0000-0000-0000-000000000000', repeat('a',64), 'efw_aaaa', false, 'a1000000-0000-0000-0000-000000000000'),
 ('f2000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000000', 'Site B', '{https://b.example}', 'b1000000-0000-0000-0000-000000000000', repeat('b',64), 'efw_bbbb', true, 'b1000000-0000-0000-0000-000000000000');

select must_fail($$insert into website_integrations (agency_id,name,allowed_origins,default_member_id,key_hash,key_prefix,created_by) values ('a0000000-0000-0000-0000-000000000000','X site','{https://a.example}','b1000000-0000-0000-0000-000000000000',repeat('c',64),'efw_cccc','a1000000-0000-0000-0000-000000000000')$$, 'another agency''s member cannot receive leads');
select must_fail($$update website_integrations set default_member_id = 'a9000000-0000-0000-0000-000000000000' where name = 'Site A'$$, 'inactive agent cannot be assigned');
select must_fail($$update website_integrations set allowed_origins = '{*}' where name = 'Site A'$$, 'wildcard domain refused');
select must_fail($$update website_integrations set allowed_origins = '{}' where name = 'Site A'$$, 'empty domain list refused');

set role service_role;
select check_that(send('a', 'https://a.example', 'f1') = 'ok', 'valid submission accepted');
select check_that(send('a', 'https://a.example', 'f1') = 'duplicate', 'repeat submission not saved twice');
select check_that(send('c', 'https://a.example', 'f2') = 'invalid_key', 'unknown key refused');
select check_that(send('a', 'https://evil.example', 'f2') = 'origin', 'unauthorised domain refused');
select check_that(send('a', 'https://b.example', 'f2') = 'origin', 'another agency''s domain refused');
select check_that(send('a', null, 'f2') = 'origin', 'missing origin refused');
select must_fail($$select public.submit_website_lead(repeat('a',64), 'https://a.example', 'No Contact', null, null, null, null, null, null, 'ip2', 'f3')$$, 'lead without email or phone refused by the database');
select check_that(send('a','https://a.example','g2') = 'ok' and send('a','https://a.example','g3') = 'ok' and send('a','https://a.example','g4') = 'ok' and send('a','https://a.example','g5') = 'ok', 'five per visitor allowed');
select check_that(send('a', 'https://a.example', 'g6') = 'rate_limited', 'sixth in ten minutes refused');
select check_that(send('a', 'https://a.example', 'g7', 'ip-other') = 'ok', 'a different visitor is still accepted');
select check_that(send('b', 'https://b.example', 'h1') = 'ok', 'agency B submission accepted');
reset role;

-- Per-website hourly ceiling, which applies even if a script fakes its address.
insert into private.website_submissions (integration_id, ip_hash, fingerprint) select 'f1000000-0000-0000-0000-000000000000', 'x' || n, 'y' || n from generate_series(1, 60) n;
select check_that(send('a', 'https://a.example', 'z1', 'fresh') = 'rate_limited', 'hourly ceiling per website');
delete from private.website_submissions;
insert into private.website_submissions (integration_id, ip_hash, fingerprint, created_at) select 'f1000000-0000-0000-0000-000000000000', 'heavy', 'd' || n, now() - interval '3 hours' from generate_series(1, 20) n;
select check_that(send('a', 'https://a.example', 'z2', 'heavy') = 'rate_limited', 'daily allowance per visitor');
delete from private.website_submissions;

select check_that((select count(*) = 6 and bool_and(agency_id = 'a0000000-0000-0000-0000-000000000000' and member_id = 'a2000000-0000-0000-0000-000000000000' and source = 'Website' and status = 'New' and not is_test)
  from leads where website_integration_id = 'f1000000-0000-0000-0000-000000000000'), 'leads get the integration''s agency and agent, Website, New');
select check_that((select is_test from leads where website_integration_id = 'f2000000-0000-0000-0000-000000000000'), 'demonstration leads are marked as tests');
select check_that((select count(*) = 6 from activities where agency_id = 'a0000000-0000-0000-0000-000000000000' and summary like 'New Website lead:%'), 'new-lead activity recorded');
select check_that((select count(*) = 6 from notifications where member_id = 'a2000000-0000-0000-0000-000000000000'), 'assigned agent notified');
select check_that((select count(*) = 6 from lead_notes where agency_id = 'a0000000-0000-0000-0000-000000000000'), 'message saved as a note');

update members set active = false where id = 'a2000000-0000-0000-0000-000000000000';
set role service_role;
select check_that(send('a', 'https://a.example', 'i1', 'ip9') = 'agent', 'refused while the receiving agent is inactive');
reset role;
update members set active = true where id = 'a2000000-0000-0000-0000-000000000000';
update website_integrations set active = false where name = 'Site A';
set role service_role;
select check_that(send('a', 'https://a.example', 'i2', 'ip9') = 'inactive', 'deactivated integration refused');
reset role;

-- Row level security
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select check_that((select count(*) = 1 from (select id from website_integrations) x), 'admin sees only own agency''s integrations');
select must_fail('select key_hash from website_integrations', 'key hash is never readable');
select must_fail($$insert into website_integrations (agency_id,name,allowed_origins,default_member_id,key_hash,key_prefix,created_by) values ('a0000000-0000-0000-0000-000000000000','Y site','{https://a.example}','a1000000-0000-0000-0000-000000000000',repeat('d',64),'efw_dddd','a1000000-0000-0000-0000-000000000000')$$, 'browser cannot insert integrations or choose a hash');
select must_fail($$update website_integrations set key_hash = repeat('e',64)$$, 'browser cannot replace a key');
select must_fail('delete from website_integrations', 'browser cannot delete integrations');
select must_fail($$select submit_website_lead(repeat('a',64),'https://a.example','n','e@e.co',null,null,null,null,null,'i','f')$$, 'signed-in users cannot call the submission function');
select must_fail('select * from private.website_submissions', 'rate-limit table is not readable');
update website_integrations set name = 'Hijacked' where id = 'f2000000-0000-0000-0000-000000000000';
update website_integrations set active = true where name = 'Site A';
select check_that((select active from website_integrations), 'admin can reactivate own integration');
insert into leads (agency_id, member_id, full_name, phone, source, is_test, website_integration_id)
  values ('a0000000-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000000', 'Manual', '0800', 'Referral', true, 'f2000000-0000-0000-0000-000000000000');
select check_that((select not is_test and website_integration_id is null from leads where full_name = 'Manual'), 'manual leads work and cannot claim a website');
update leads set is_test = true, status = 'Contacted', member_id = 'a1000000-0000-0000-0000-000000000000' where website_integration_id is not null;
select check_that((select count(*) = 6 and bool_and(not is_test and status = 'Contacted') from leads where website_integration_id is not null), 'website leads can be updated and reassigned; origin marks are kept');
select id as lead from leads where website_integration_id is not null limit 1 \gset
select convert_lead(:'lead', gen_random_uuid());
select check_that((select status = 'Converted' from leads where id = :'lead'), 'website lead converts');
delete from leads where id = :'lead';
select check_that((select count(*) = 0 from leads where id = :'lead'), 'website lead can be deleted');

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select check_that((select count(*) = 0 from (select id from website_integrations) x), 'agents cannot see integrations');
update website_integrations set active = false;

set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select check_that((select count(*) = 1 and bool_and(agency_id = 'b0000000-0000-0000-0000-000000000000') from website_integrations), 'agency B sees only its own integration');
select check_that((select count(*) = 1 from leads), 'agency B sees none of A''s website leads');
reset role;
select check_that((select name = 'Site B' from website_integrations where id = 'f2000000-0000-0000-0000-000000000000') and (select active from website_integrations where name = 'Site A'), 'cross-agency and agent edits changed nothing');

update website_integrations set revoked_at = now(), active = false where name = 'Site A';
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select must_fail($$update website_integrations set active = true where name = 'Site A'$$, 'revoked integration cannot be reactivated');
reset role; set role anon;
select must_fail('select id from website_integrations', 'signed-out visitors cannot read integrations');
select must_fail($$select submit_website_lead(repeat('a',64),'https://a.example','n','e@e.co',null,null,null,null,null,'i','f')$$, 'signed-out visitors cannot call the database function directly');
