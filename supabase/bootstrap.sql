-- Creates your agency and first administrator. Run once, after the migrations.
-- First: Supabase dashboard > Authentication > Users > Add user (set a password, auto-confirm).
-- Then edit the three values below and run this in the SQL editor.
with new_agency as (
  insert into agencies (name) values ('Your Agency Name') returning id
)
insert into members (agency_id, user_id, role, full_name, email)
select new_agency.id, u.id, 'admin', 'Your Full Name', u.email
from new_agency, auth.users u
where u.email = 'you@example.com'
returning full_name, email;
