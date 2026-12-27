// Everything that talks to Supabase. Row level security decides what each query returns.
import { SupabaseClient } from "@supabase/supabase-js";
import { Agency, Data, DealStage, ID, Me } from "../types";
import { isoDate, newId } from "../lib/format";

export type Collection = "agents" | "leads" | "contacts" | "properties" | "deals" | "appointments" | "tasks";
type Row = Record<string, any>;

const PHOTOS = "property-photos";
const check = <T,>({ data, error }: { data: T; error: { message: string } | null }) => {
  if (error) throw new Error(error.message);
  return data;
};

/** The API returns at most 1000 rows per request, so page through. */
async function all(db: SupabaseClient, table: string, order: string, ascending = false): Promise<Row[]> {
  const rows: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const page = check(await db.from(table).select("*").order(order, { ascending }).order("id").range(from, from + 999)) as Row[];
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}

const day = (ts: string) => isoDate(new Date(ts));
const time = (ts: string) => new Date(ts).toTimeString().slice(0, 5);
const ago = (ts: string) => {
  const mins = Math.max(0, Math.round((Date.now() - Date.parse(ts)) / 60000));
  if (mins < 2) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  if (mins < 1440) return `${Math.floor(mins / 60)} hr ago`;
  return mins < 2880 ? "Yesterday" : `${Math.floor(mins / 1440)} days ago`;
};

export async function loadMe(db: SupabaseClient, userId: string): Promise<Me | null> {
  const m = check(await db.from("members").select("id, agency_id, role, full_name").eq("user_id", userId).eq("active", true).maybeSingle()) as Row | null;
  return m && { id: m.id, name: m.full_name, role: m.role, agencyId: m.agency_id };
}

export async function loadAll(db: SupabaseClient, me: Me): Promise<Data> {
  const [agencies, members, contacts, leads, notes, properties, deals, appointments, tasks, activities, notifications, history] = await Promise.all([
    all(db, "agencies", "created_at"), all(db, "members", "joined_on", true), all(db, "contacts", "created_at"), all(db, "leads", "created_at"),
    all(db, "lead_notes", "created_at"), all(db, "properties", "listed_at"), all(db, "deals", "created_at"), all(db, "appointments", "starts_at", true),
    all(db, "tasks", "due_on", true),
    db.from("activities").select("*").order("created_at", { ascending: false }).limit(20).then((r) => check(r) as Row[]),
    db.from("notifications").select("*").order("created_at", { ascending: false }).limit(20).then((r) => check(r) as Row[]),
    all(db, "deal_stage_history", "changed_at", true),
  ]);
  const agency = agencies[0];
  const mine = members.find((m) => m.id === me.id)!;
  const contactName = new Map(contacts.map((c) => [c.id, c.full_name]));
  const leadName = new Map(leads.map((l) => [l.id, l.full_name]));
  const propertyTitle = new Map(properties.map((p) => [p.id, p.title]));
  const stageChanged = new Map(history.map((h) => [h.deal_id, h.changed_at])); // oldest first, so the latest wins

  // Photos are private: swap stored paths for short-lived signed links.
  const paths = properties.flatMap((p) => p.image_paths.slice(0, 1));
  const signed = new Map<string, string>();
  if (paths.length) {
    const { data } = await db.storage.from(PHOTOS).createSignedUrls(paths, 60 * 60 * 12);
    data?.forEach((s) => s.signedUrl && s.path && signed.set(s.path, s.signedUrl));
  }

  return {
    agency: {
      name: agency.name, email: agency.email ?? "", phone: agency.phone ?? "", address: agency.address ?? "", commission: Number(agency.commission_rate),
      emailAlerts: mine.email_alerts, taskReminders: mine.task_reminders, weeklyDigest: mine.weekly_digest,
    },
    stageProbability: { ...agency.stage_probability, "Closed Won": 100, "Closed Lost": 0 },
    agents: members.filter((m) => m.active).map((m) => ({
      id: m.id, name: m.full_name, role: m.job_title ?? (m.role === "admin" ? "Administrator" : "Sales Agent"), access: m.role,
      email: m.email, phone: m.phone ?? "", area: m.coverage_area ?? "", target: Number(m.annual_target), joined: m.joined_on,
    })),
    contacts: contacts.map((c) => ({
      id: c.id, name: c.full_name, email: c.email ?? "", phone: c.phone ?? "", type: c.type, status: c.active ? "Active" : "Inactive",
      agentId: c.member_id, company: c.company ?? undefined, since: day(c.created_at),
    })),
    leads: leads.map((l) => ({
      id: l.id, name: l.full_name, email: l.email ?? "", phone: l.phone ?? "", source: l.source, status: l.status, agentId: l.member_id,
      contactId: l.contact_id ?? undefined, budget: Number(l.budget ?? 0), interest: l.interest ?? undefined, location: l.preferred_area ?? "", isTest: l.is_test,
      createdAt: day(l.created_at), notes: notes.filter((n) => n.lead_id === l.id).map((n) => ({ date: day(n.created_at), text: n.body, system: !n.author_id })),
    })),
    properties: properties.map((p) => ({
      id: p.id, title: p.title, location: p.location, price: Number(p.price), type: p.type, status: p.status, listing: p.listing, agentId: p.member_id,
      beds: p.bedrooms, baths: p.bathrooms, area: Number(p.area_sqm ?? 0), views: p.views, enquiries: p.enquiries, listedAt: day(p.listed_at),
      image: signed.get(p.image_paths[0]), description: p.description ?? "",
    })),
    deals: deals.map((d) => ({
      id: d.id, title: propertyTitle.get(d.property_id) ?? "Property", client: contactName.get(d.contact_id) ?? "Client", contactId: d.contact_id,
      propertyId: d.property_id, agentId: d.member_id, value: Number(d.value), stage: d.stage, createdAt: day(d.created_at),
      expectedClose: d.expected_close ?? day(d.created_at), closedAt: d.closed_at ? day(d.closed_at) : undefined,
      stageChangedAt: stageChanged.has(d.id) ? day(stageChanged.get(d.id)) : undefined,
    })),
    appointments: appointments.map((a) => ({
      id: a.id, title: a.title, type: a.type, status: a.status, date: day(a.starts_at), time: time(a.starts_at), duration: a.duration_minutes,
      client: contactName.get(a.contact_id) ?? leadName.get(a.lead_id) ?? "Client", contactId: a.contact_id ?? undefined, leadId: a.lead_id ?? undefined,
      agentId: a.member_id, propertyId: a.property_id ?? undefined, notes: a.notes ?? undefined,
    })),
    tasks: tasks.map((t) => ({
      id: t.id, title: t.title, due: t.due_on, priority: t.priority, agentId: t.member_id, dealId: t.deal_id ?? undefined, propertyId: t.property_id ?? undefined,
      related: propertyTitle.get(t.property_id) ?? contactName.get(deals.find((d) => d.id === t.deal_id)?.contact_id) ?? undefined, done: !!t.completed_at,
    })),
    activities: activities.map((a) => ({ id: String(a.id), kind: a.kind, text: a.summary, at: ago(a.created_at) })),
    notifications: notifications.map((n) => ({ id: n.id, title: n.title, body: n.body ?? "", link: n.link ?? "overview", at: ago(n.created_at), read: !!n.read_at })),
  };
}

const TABLE: Record<Collection, string> = { agents: "members", leads: "leads", contacts: "contacts", properties: "properties", deals: "deals", appointments: "appointments", tasks: "tasks" };

/** App field name -> column value. Only the keys present in the patch are written. */
function columns(k: Collection, v: Row): Row {
  const map: Record<Collection, Record<string, string>> = {
    agents: { name: "full_name", role: "job_title", email: "email", phone: "phone", area: "coverage_area", target: "annual_target" },
    contacts: { name: "full_name", email: "email", phone: "phone", type: "type", company: "company", agentId: "member_id" },
    leads: { name: "full_name", email: "email", phone: "phone", source: "source", status: "status", interest: "interest", budget: "budget", location: "preferred_area", agentId: "member_id" },
    properties: { title: "title", location: "location", price: "price", type: "type", status: "status", listing: "listing", beds: "bedrooms", baths: "bathrooms", area: "area_sqm", description: "description", agentId: "member_id" },
    deals: { contactId: "contact_id", propertyId: "property_id", value: "value", stage: "stage", expectedClose: "expected_close", agentId: "member_id" },
    appointments: { title: "title", type: "type", status: "status", duration: "duration_minutes", notes: "notes", contactId: "contact_id", leadId: "lead_id", propertyId: "property_id", agentId: "member_id" },
    tasks: { title: "title", due: "due_on", priority: "priority", agentId: "member_id", dealId: "deal_id", propertyId: "property_id" },
  };
  const row: Row = {};
  for (const [field, col] of Object.entries(map[k])) if (field in v) row[col] = v[field] === "" ? null : v[field];
  if (k === "contacts" && "status" in v) row.active = v.status === "Active";
  if (k === "tasks" && "done" in v) row.completed_at = v.done ? new Date().toISOString() : null;
  if (k === "appointments" && v.date && v.time) row.starts_at = new Date(`${v.date}T${v.time}`).toISOString();
  if (k === "properties" && row.area_sqm === 0) row.area_sqm = null;
  return row;
}

export function createRemote(db: SupabaseClient, me: Me) {
  const ownRow = (id: ID) => ({ id, agency_id: me.agencyId });
  return {
    load: () => loadAll(db, me),

    async insert(k: Collection, item: Row) {
      const row: Row = { ...columns(k, item), ...ownRow(item.id) };
      if (k === "properties" && item.image?.startsWith("data:")) {
        const blob = await (await fetch(item.image)).blob();
        const path = `${me.agencyId}/${newId()}.${blob.type.split("/")[1]}`;
        check(await db.storage.from(PHOTOS).upload(path, blob, { contentType: blob.type }));
        row.image_paths = [path];
      }
      check(await db.from(TABLE[k]).insert(row));
      if (k === "leads" && item.notes?.[0]) await this.note(item.id, item.notes[0].text);
    },

    async update(k: Collection, id: ID, patch: Row) {
      const row = columns(k, patch);
      if (!Object.keys(row).length) return;
      // Ask for the row back: a change refused by row security otherwise looks like success.
      const changed = check(await db.from(TABLE[k]).update(row).eq("id", id).select("id")) as Row[];
      if (!changed.length) throw new Error("You don't have permission to change this record");
    },

    async remove(k: Collection, id: ID) {
      const gone = check(await db.from(TABLE[k]).delete().eq("id", id).select("id")) as Row[];
      if (!gone.length) throw new Error("You don't have permission to delete this record");
    },

    async note(leadId: ID, body: string) {
      check(await db.from("lead_notes").insert({ agency_id: me.agencyId, lead_id: leadId, author_id: me.id, body }));
    },

    async convertLead(leadId: ID, contactId: ID) {
      check(await db.rpc("convert_lead", { p_lead_id: leadId, p_contact_id: contactId }));
    },

    async moveDeal(id: ID, stage: DealStage) {
      await this.update("deals", id, { stage });
    },

    async saveSettings(agency: Agency, probability: Record<string, number>) {
      if (me.role === "admin") {
        const { "Closed Won": _w, "Closed Lost": _l, ...open } = probability;
        check(await db.from("agencies").update({ name: agency.name, email: agency.email, phone: agency.phone, address: agency.address, commission_rate: agency.commission, stage_probability: open }).eq("id", me.agencyId));
      }
      check(await db.rpc("set_my_preferences", { p_email_alerts: agency.emailAlerts, p_task_reminders: agency.taskReminders, p_weekly_digest: agency.weeklyDigest }));
    },

    async markRead(ids: ID[]) {
      if (ids.length) check(await db.from("notifications").update({ read_at: new Date().toISOString() }).in("id", ids));
    },

    async invite(member: Row) {
      const { data, error } = await db.functions.invoke("invite-member", {
        body: { full_name: member.name, email: member.email, phone: member.phone, job_title: member.role, coverage_area: member.area, annual_target: member.target },
      });
      if (error || data?.error) throw new Error(data?.error ?? "The invitation could not be sent. Check that the invite-member function is deployed.");
    },
  };
}
export type Remote = ReturnType<typeof createRemote>;
