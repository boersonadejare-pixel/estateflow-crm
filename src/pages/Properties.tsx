import { useState } from "react";
import { Bath, BedDouble, CalendarPlus, LayoutGrid, List, MapPin, Maximize, Plus } from "lucide-react";
import { useStore, useLookup } from "../store/store";
import { Avatar, Badge, Button, Drawer, EmptyState, PageHeader, Person, SearchInput, Select } from "../components/ui";
import { CreateForm, FormKind } from "../components/forms";
import { PropertyArt } from "../components/PropertyArt";
import { Property, PROPERTY_STATUSES, PROPERTY_TYPES } from "../types";
import { fmtDate, money, moneyFull } from "../lib/format";
import { go } from "../lib/router";

const price = (p: Property) => `${money(p.price)}${p.listing === "Rent" ? " /yr" : ""}`;
const Specs = ({ p }: { p: Property }) => (
  <div className="specs">
    {p.beds > 0 && <span><BedDouble size={14} />{p.beds} beds</span>}
    {p.baths > 0 && <span><Bath size={14} />{p.baths} baths</span>}
    <span><Maximize size={14} />{p.area} m²</span>
  </div>
);

export function Properties({ id }: { id?: string }) {
  const { data, update, toast, me, isAdmin } = useStore();
  const { agent } = useLookup();
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [owner, setOwner] = useState("");
  const [sort, setSort] = useState("new");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [form, setForm] = useState<FormKind | null>(null);

  const rows = data.properties.filter((p) => (!type || p.type === type) && (!status || p.status === status) && (!owner || p.agentId === owner) && `${p.title} ${p.location}`.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => sort === "high" ? b.price - a.price : sort === "low" ? a.price - b.price : b.listedAt.localeCompare(a.listedAt));
  const p = data.properties.find((x) => x.id === id);
  const clear = () => { setQ(""); setType(""); setStatus(""); setOwner(""); };

  return (
    <>
      <PageHeader title="Properties" subtitle={`${data.properties.filter((x) => x.status === "Available").length} of ${data.properties.length} listings available`}>
        <Button variant="primary" onClick={() => setForm("property")}><Plus size={16} />Add property</Button>
      </PageHeader>
      <div className="card toolbar">
        <SearchInput value={q} onChange={setQ} placeholder="Search title or location" />
        <Select label="Type" value={type} onChange={setType} options={PROPERTY_TYPES} all="All types" />
        <Select label="Availability" value={status} onChange={setStatus} options={PROPERTY_STATUSES} all="Any status" />
        <Select label="Agent" value={owner} onChange={setOwner} options={data.agents.map((a) => [a.id, a.name] as [string, string])} all="All agents" />
        <Select label="Sort" value={sort} onChange={setSort} options={[["new", "Newest first"], ["high", "Price: high to low"], ["low", "Price: low to high"]]} />
        <div className="segmented">
          <button type="button" className={view === "grid" ? "on" : ""} onClick={() => setView("grid")} aria-label="Grid view" aria-pressed={view === "grid"}><LayoutGrid size={15} /></button>
          <button type="button" className={view === "list" ? "on" : ""} onClick={() => setView("list")} aria-label="List view" aria-pressed={view === "list"}><List size={15} /></button>
        </div>
      </div>

      {rows.length === 0 ? <div className="card"><EmptyState title="No properties match" hint="Widen your filters to see more listings." action={<Button onClick={clear}>Clear filters</Button>} /></div> : view === "grid" ? (
        <div className="prop-grid">
          {rows.map((x) => (
            <a key={x.id} href={`#properties-${x.id}`} className="card prop">
              <div className="prop-img"><PropertyArt property={x} /><Badge label={x.status} /><span>For {x.listing.toLowerCase()}</span></div>
              <div className="prop-body">
                <div className="prop-price"><strong>{price(x)}</strong><small>{x.type}</small></div>
                <h3>{x.title}</h3>
                <p><MapPin size={14} />{x.location}</p>
                <Specs p={x} />
                <footer><Avatar name={agent(x.agentId)?.name ?? "?"} size={26} />{agent(x.agentId)?.name}</footer>
              </div>
            </a>
          ))}
        </div>
      ) : (
        <div className="card table-wrap">
          <table className="table stack">
            <thead><tr><th>Property</th><th>Type</th><th>Price</th><th>Status</th><th>Agent</th></tr></thead>
            <tbody>{rows.map((x) => (
              <tr key={x.id} onClick={() => go("properties", x.id)}>
                <td data-l="Property"><a className="thumb" href={`#properties-${x.id}`}><PropertyArt property={x} /><span className="two"><strong>{x.title}</strong><small>{x.location}</small></span></a></td>
                <td data-l="Type">{x.type}</td><td data-l="Price">{price(x)}</td><td data-l="Status"><Badge label={x.status} /></td><td data-l="Agent">{agent(x.agentId)?.name}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}

      {p && (
        <Drawer title={p.title} subtitle={p.location} onClose={() => go("properties")}
          footer={<>
            <Button onClick={() => setForm("appointment")}><CalendarPlus size={15} />Book viewing</Button>
            <span className="spacer" />
            <Button variant="primary" onClick={() => setForm("deal")}>Create deal</Button>
          </>}>
          <div className="hero-art"><PropertyArt property={p} /></div>
          <div className="prop-price big"><strong>{moneyFull(p.price)}{p.listing === "Rent" ? " /yr" : ""}</strong><Badge label={p.status} /></div>
          <Specs p={p} />
          <p className="muted">{p.description}</p>
          <dl className="facts">
            <div><dt>Availability</dt><dd>{!isAdmin && p.agentId !== me.id ? p.status : <Select label="Availability" value={p.status} onChange={(v) => { update("properties", p.id, { status: v as Property["status"] }, `${p.title} marked ${v}`); toast("Availability updated"); }} options={PROPERTY_STATUSES} />}</dd></div>
            <div><dt>Type</dt><dd>{p.type}</dd></div>
            <div><dt>Listed</dt><dd>{fmtDate(p.listedAt)}</dd></div>
            <div><dt>Interest</dt><dd>{p.views} views, {p.enquiries} enquiries</dd></div>
          </dl>
          {p.credit && p.image?.includes("unsplash.com") && <small>Representative photo by {p.credit} on Unsplash, not of an actual property.</small>}
          {data.deals.some((d) => d.propertyId === p.id) && (<>
            <h3>Deals</h3>
            <ul className="mini">{data.deals.filter((d) => d.propertyId === p.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5).map((d) => <li key={d.id}><a href={`#deals-${d.id}`}>{d.client}</a><span>{money(d.value)} <Badge label={d.stage} /></span></li>)}</ul>
          </>)}
          {data.leads.some((l) => l.propertyId === p.id) && (<>
            <h3>Latest enquiries</h3>
            <ul className="mini">{data.leads.filter((l) => l.propertyId === p.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5).map((l) => <li key={l.id}><a href={`#leads-${l.id}`}>{l.name}</a><span>{fmtDate(l.createdAt)}</span></li>)}</ul>
          </>)}
          <h3>Assigned agent</h3>
          <a href={`#agents-${p.agentId}`}><Person name={agent(p.agentId)?.name ?? ""} sub={agent(p.agentId)?.phone} /></a>
        </Drawer>
      )}
      {form && <CreateForm kind={form} onClose={() => setForm(null)} preset={p ? { propertyId: p.id, agentId: p.agentId, title: `Viewing: ${p.title}`, type: "Viewing" } : {}} />}
    </>
  );
}
