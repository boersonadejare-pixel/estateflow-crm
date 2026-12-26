-- The app chooses the new contact's id so it can use it immediately.
drop function convert_lead(uuid);
create function convert_lead(p_lead_id uuid, p_contact_id uuid default gen_random_uuid()) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare l public.leads; v_contact uuid;
begin
  select * into l from public.leads where id = p_lead_id for update;
  if not found then raise exception 'Lead not found'; end if;
  v_contact := l.contact_id;
  if v_contact is null then
    insert into public.contacts (id, agency_id, member_id, full_name, email, phone)
    values (p_contact_id, l.agency_id, l.member_id, l.full_name, l.email, l.phone) returning id into v_contact;
  end if;
  update public.leads set status = 'Converted', contact_id = v_contact where id = l.id;
  return v_contact;
end $$;
revoke execute on function convert_lead(uuid, uuid) from public, anon;
grant execute on function convert_lead(uuid, uuid) to authenticated;

-- Private bucket for property photos. Files live under a folder named after the agency.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('property-photos', 'property-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']);

create policy agency_reads_photos on storage.objects for select to authenticated
  using (bucket_id = 'property-photos' and (storage.foldername(name))[1] = private.agency_id()::text);
create policy agency_adds_photos on storage.objects for insert to authenticated
  with check (bucket_id = 'property-photos' and (storage.foldername(name))[1] = private.agency_id()::text);
create policy admin_removes_photos on storage.objects for delete to authenticated
  using (bucket_id = 'property-photos' and (storage.foldername(name))[1] = private.agency_id()::text and private.is_admin());
