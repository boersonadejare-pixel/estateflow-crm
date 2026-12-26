import { useState } from "react";
import { CalendarPlus, Mail, Phone, Plus } from "lucide-react";
import { useStore, useLookup } from "../store/store";
import { Badge, Button, Drawer, EmptyState, PageHeader, Person, SearchInput, Segmented, Select } from "../components/ui";
import { CreateForm } from "../components/forms";
import { CONTACT_TYPES } from "../types";
import { fmtDate, money } from "../lib/format";
import { go } from "../lib/router";

export function Contacts({ id }: { id?: string }) {
  const { data, update, toast } = useStore();
  const { agent } = useLookup();
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [state, setState] = useState<"All" | "Active" | "Inactive">("All");
  const [adding, setAdding] = useState(false);
  const [booking, setBooking] = useState(false);
  const rows = data.contacts.filter((c) => (!type || c.type === type) && (state === "All" || c.status === state) && `${c.name} ${c.email} ${c.phone} ${c.company ?? ""}`.toLowerCase().includes(q.trim().toLowerCase()));
  const c = data.contacts.find((x) => x.id === id);
  const deals = c ? data.deals.filter((d) => d.contactId === c.id) : [];

  return (
    <>
      <PageHeader title="Contacts" subtitle="Buyers, sellers, landlords, tenants and investors">
        <Button variant="primary" onClick={() => setAdding(true)}><Plus size={16} />Add contact</Button>
      </PageHeader>
      <section className="card">
        <div className="toolbar">
          <SearchInput value={q} onChange={setQ} placeholder="Search contacts" />
          <Select label="Type" value={type} onChange={setType} options={CONTACT_TYPES} all="All types" />
          <Segmented value={state} onChange={setState} options={["All", "Active", "Inactive"]} />
        </div>
        {rows.length === 0 ? <EmptyState title="No contacts found" hint="Adjust the search or add a new contact." action={<Button onClick={() => setAdding(true)}>Add contact</Button>} /> : (
          <div className="table-wrap">
            <table className="table stack">
              <thead><tr><th>Name</th><th>Contact</th><th>Type</th><th>Status</th><th>Agent</th><th>Client since</th></tr></thead>
              <tbody>{rows.map((x) => (
                <tr key={x.id} onClick={() => go("contacts", x.id)}>
                  <td data-l="Name"><a href={`#contacts-${x.id}`}><Person name={x.name} sub={x.company ?? "Individual"} /></a></td>
                  <td data-l="Contact"><span className="two">{x.phone}<small>{x.email}</small></span></td>
                  <td data-l="Type">{x.type}</td><td data-l="Status"><Badge label={x.status} /></td>
                  <td data-l="Agent">{agent(x.agentId)?.name}</td><td data-l="Since">{fmtDate(x.since)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
      {c && (
        <Drawer title={c.name} subtitle={`${c.type} · ${c.company ?? "Individual"}`} onClose={() => go("contacts")}
          footer={<>
            <Button onClick={() => { update("contacts", c.id, { status: c.status === "Active" ? "Inactive" : "Active" }); toast("Contact updated"); }}>Mark {c.status === "Active" ? "inactive" : "active"}</Button>
            <span className="spacer" />
            <Button variant="primary" onClick={() => setBooking(true)}><CalendarPlus size={15} />Schedule</Button>
          </>}>
          <div className="contact-lines"><span><Phone size={15} />{c.phone}</span><span><Mail size={15} />{c.email}</span></div>
          <dl className="facts">
            <div><dt>Status</dt><dd><Badge label={c.status} /></dd></div>
            <div><dt>Agent</dt><dd>{agent(c.agentId)?.name}</dd></div>
            <div><dt>Client since</dt><dd>{fmtDate(c.since)}</dd></div>
          </dl>
          <h3>Deals</h3>
          {deals.length === 0 ? <p className="muted">No deals yet.</p> : <ul className="mini">{deals.map((d) => <li key={d.id}><a href={`#deals-${d.id}`}>{d.title}</a><span>{money(d.value)} <Badge label={d.stage} /></span></li>)}</ul>}
        </Drawer>
      )}
      {booking && c && <CreateForm kind="appointment" onClose={() => setBooking(false)} preset={{ contactId: c.id, agentId: c.agentId, title: `Meeting with ${c.name}`, type: "Meeting" }} />}
      {adding && <CreateForm kind="contact" onClose={() => setAdding(false)} />}
    </>
  );
}
