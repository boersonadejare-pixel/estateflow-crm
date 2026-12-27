import { useEffect, useState } from "react";
import { ArrowUpDown, CalendarPlus, Handshake, Mail, Phone, Plus } from "lucide-react";
import { useStore, useLookup } from "../store/store";
import { Badge, Button, ConfirmButton, Drawer, EmptyState, PageHeader, Person, SearchInput, Select } from "../components/ui";
import { CreateForm, FormKind } from "../components/forms";
import { Lead, LEAD_SOURCES, LEAD_STATUSES } from "../types";
import { fmtDate, moneyFull, money } from "../lib/format";
import { go } from "../lib/router";
import { interestedProperty, lastContact, LEAD_STAGES, leadStage } from "../lib/insights";

const PAGE = 12;
type Sort = "createdAt" | "name" | "budget";

export function Leads({ id }: { id?: string }) {
  const { data } = useStore();
  const { agent } = useLookup();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [source, setSource] = useState("");
  const [owner, setOwner] = useState("");
  const [sort, setSort] = useState<{ key: Sort; dir: 1 | -1 }>({ key: "createdAt", dir: -1 });
  const [page, setPage] = useState(0);
  const [adding, setAdding] = useState(false);
  useEffect(() => setPage(0), [q, status, source, owner]);

  const base = data.leads.filter((l) =>
    (!source || l.source === source) && (!owner || l.agentId === owner) &&
    `${l.name} ${l.email} ${l.phone} ${l.location}`.toLowerCase().includes(q.trim().toLowerCase()));
  const rows = base.filter((l) => !status || leadStage(data, l) === status)
    .sort((a, b) => (sort.key === "budget" ? a.budget - b.budget : a[sort.key].localeCompare(b[sort.key])) * sort.dir);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const current = Math.min(page, pages - 1);
  const selected = data.leads.find((l) => l.id === id);
  const th = (key: Sort, label: string) => (
    <th aria-sort={sort.key === key ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
      <button type="button" onClick={() => setSort({ key, dir: sort.key === key ? (-sort.dir as 1 | -1) : key === "name" ? 1 : -1 })}>{label}<ArrowUpDown size={12} /></button>
    </th>
  );
  const clear = () => { setQ(""); setStatus(""); setSource(""); setOwner(""); };

  return (
    <>
      <PageHeader title="Leads" subtitle={`${data.leads.length} enquiries across ${LEAD_SOURCES.length} channels`}>
        <Button variant="primary" onClick={() => setAdding(true)}><Plus size={16} />Add lead</Button>
      </PageHeader>

      <div className="chips">
        {["", ...LEAD_STAGES].map((s) => (
          <button type="button" key={s} className={status === s ? "on" : ""} aria-pressed={status === s} onClick={() => setStatus(s)}>
            {s || "All"}<em>{s ? base.filter((l) => leadStage(data, l) === s).length : base.length}</em>
          </button>
        ))}
      </div>

      <section className="card">
        <div className="toolbar">
          <SearchInput value={q} onChange={setQ} placeholder="Search name, email, phone or area" />
          <Select label="Source" value={source} onChange={setSource} options={LEAD_SOURCES} all="All sources" />
          <Select label="Agent" value={owner} onChange={setOwner} options={data.agents.map((a) => [a.id, a.name] as [string, string])} all="All agents" />
          {(q || status || source || owner) && <Button variant="ghost" onClick={clear}>Clear filters</Button>}
        </div>
        {rows.length === 0 ? <EmptyState title="No leads match these filters" hint="Try a different search or clear the filters." action={<Button onClick={clear}>Clear filters</Button>} /> : (
          <>
            <div className="table-wrap">
              <table className="table stack">
                <thead><tr>{th("name", "Lead")}<th>Contact</th><th>Status</th><th>Source</th><th>Interested property</th><th>Assigned agent</th>{th("budget", "Budget")}{th("createdAt", "Created")}<th>Last contact</th></tr></thead>
                <tbody>
                  {rows.slice(current * PAGE, (current + 1) * PAGE).map((l) => (
                    <tr key={l.id} onClick={() => go("leads", l.id)}>
                      <td data-l="Lead"><a href={`#leads-${l.id}`}><Person name={l.name} sub={[l.interest, l.location].filter(Boolean).join(", ") || undefined} /></a>{l.isTest && <span className="badge tone-violet test-mark">Test</span>}</td>
                      <td data-l="Contact"><span className="two">{l.phone}<small>{l.email}</small></span></td>
                      <td data-l="Status"><Badge label={leadStage(data, l)} /></td>
                      <td data-l="Source">{l.source}</td>
                      <td data-l="Property">{interestedProperty(data, l)?.title ?? "Not chosen"}</td>
                      <td data-l="Agent">{agent(l.agentId)?.name}</td>
                      <td data-l="Budget">{l.budget ? money(l.budget) : "Not set"}</td>
                      <td data-l="Created">{fmtDate(l.createdAt)}</td>
                      <td data-l="Last contact">{lastContact(data, l) ? fmtDate(lastContact(data, l)!) : "Not yet"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pager">
              <span>{current * PAGE + 1}–{Math.min((current + 1) * PAGE, rows.length)} of {rows.length}</span>
              <Button size="sm" disabled={current === 0} onClick={() => setPage(current - 1)}>Previous</Button>
              <Button size="sm" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Next</Button>
            </div>
          </>
        )}
      </section>

      {selected && <LeadDetail key={selected.id} lead={selected} />}
      {id && !selected && <Drawer title="Lead not found" onClose={() => go("leads")}><EmptyState title="This lead no longer exists" hint="It may have been deleted." /></Drawer>}
      {adding && <CreateForm kind="lead" onClose={() => setAdding(false)} />}
    </>
  );
}

function LeadDetail({ lead: l }: { lead: Lead }) {
  const { data, update, remove, toast, addNote, convertLead, isAdmin } = useStore();
  const [note, setNote] = useState("");
  const [form, setForm] = useState<FormKind | null>(null);
  const match = data.properties.filter((p) => p.status === "Available" && p.listing === "Sale" && (!l.interest || p.type === l.interest) && (!l.budget || p.price <= l.budget * 1.2));

  const setStatus = (status: Lead["status"]) => {
    if (status === "Converted") {
      convertLead(l.id);
      return toast("Converted and added to contacts");
    }
    update("leads", l.id, { status }, `${l.name} marked ${status}`);
    toast(`Status set to ${status}`);
  };

  return (
    <>
      <Drawer title={l.name} subtitle={`Added ${fmtDate(l.createdAt)}`} onClose={() => go("leads")}
        footer={<>
          <ConfirmButton onConfirm={() => { remove("leads", l.id); toast("Lead deleted"); go("leads"); }}>Delete</ConfirmButton>
          <span className="spacer" />
          <Button onClick={() => setForm("appointment")}><CalendarPlus size={15} />Schedule</Button>
          <Button variant="primary" onClick={() => setForm("deal")}><Handshake size={15} />Create deal</Button>
        </>}>
        {l.isTest && <p className="notice">Test enquiry from a demonstration integration. It is not from a real customer.</p>}
        <div className="contact-lines">
          <span><Phone size={15} />{l.phone}</span><span><Mail size={15} />{l.email}</span>
        </div>
        <dl className="facts">
          <div><dt>Status</dt><dd><Select label="Status" value={l.status} onChange={(v) => setStatus(v as Lead["status"])} options={LEAD_STATUSES} /></dd></div>
          <div><dt>Assigned agent</dt><dd>{!isAdmin ? data.agents.find((a) => a.id === l.agentId)?.name : <Select label="Assigned agent" value={l.agentId} onChange={(v) => { update("leads", l.id, { agentId: v }); toast("Lead reassigned"); }} options={data.agents.map((a) => [a.id, a.name] as [string, string])} />}</dd></div>
          <div><dt>Source</dt><dd>{l.source}</dd></div>
          <div><dt>Budget</dt><dd>{l.budget ? moneyFull(l.budget) : "Not set"}</dd></div>
          <div><dt>Interested in</dt><dd>{interestedProperty(data, l) ? <a className="link" href={`#properties-${interestedProperty(data, l)!.id}`}>{interestedProperty(data, l)!.title}</a> : l.interest ?? "Not specified"}</dd></div>
          <div><dt>Last contact</dt><dd>{lastContact(data, l) ? fmtDate(lastContact(data, l)!) : "Not yet contacted"}</dd></div>
          <div><dt>Preferred area</dt><dd>{l.location || "Not specified"}</dd></div>
        </dl>

        {l.contactId && data.deals.some((d) => d.contactId === l.contactId) && (<>
          <h3>Deals</h3>
          <ul className="mini">{data.deals.filter((d) => d.contactId === l.contactId).map((d) => <li key={d.id}><a href={`#deals-${d.id}`}>{d.title}</a><span>{money(d.value)} <Badge label={d.stage} /></span></li>)}</ul>
        </>)}
        <h3>Matching listings</h3>
        {match.length === 0 ? <p className="muted">No available {l.interest?.toLowerCase()} listings within this budget.</p> : (
          <ul className="mini">{match.slice(0, 3).map((p) => <li key={p.id}><a href={`#properties-${p.id}`}>{p.title}</a><span>{money(p.price)}</span></li>)}</ul>
        )}

        <h3>Notes and history</h3>
        <form className="note-form" onSubmit={(e) => { e.preventDefault(); if (!note.trim()) return; addNote(l.id, note.trim()); setNote(""); }}>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note from your last conversation" aria-label="New note" />
          <button type="submit" className="btn btn-secondary" disabled={!note.trim()}>Add note</button>
        </form>
        <ul className="timeline">{l.notes.map((n, i) => <li key={i}><p>{n.text}</p><small>{fmtDate(n.date)}</small></li>)}</ul>
      </Drawer>
      {form && <CreateForm kind={form} onClose={() => setForm(null)} preset={{ ...(l.contactId ? { contactId: l.contactId } : { leadId: l.id }), agentId: l.agentId, title: `Follow-up with ${l.name}`, type: "Follow-up", ...(match[0] ? { propertyId: match[0].id } : {}) }} />}
    </>
  );
}
