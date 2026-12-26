import { useState } from "react";
import { Mail, MapPin, Phone, Plus } from "lucide-react";
import { useStore } from "../store/store";
import { Avatar, Badge, Button, Drawer, EmptyState, PageHeader, SearchInput } from "../components/ui";
import { CreateForm } from "../components/forms";
import { agentStats, openDeals } from "../lib/metrics";
import { fmtDate, money } from "../lib/format";
import { go } from "../lib/router";

export function Agents({ id }: { id?: string }) {
  const { data, me, live, isAdmin } = useStore();
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const stats = agentStats(data);
  const rows = stats.filter((s) => `${s.agent.name} ${s.agent.area} ${s.agent.role}`.toLowerCase().includes(q.trim().toLowerCase()));
  // Agents see the team directory, but performance figures only for themselves.
  const visible = (agentId: string) => isAdmin || agentId === me.id;
  const sel = stats.find((s) => s.agent.id === id && visible(s.agent.id));
  return (
    <>
      <PageHeader title="Agents" subtitle="Last 12 months, against annual targets">
        {isAdmin && <Button variant="primary" onClick={() => setAdding(true)}><Plus size={16} />{live ? "Invite agent" : "Add agent"}</Button>}
      </PageHeader>
      <div className="card toolbar"><SearchInput value={q} onChange={setQ} placeholder="Search name, role or area" /></div>
      {rows.length === 0 ? <div className="card"><EmptyState title="No agents found" hint="Try another name or area." /></div> : (
        <div className="agent-grid">
          {rows.map((s) => (
            <a key={s.agent.id} href={`#agents-${s.agent.id}`} className="card agent">
              <header><Avatar name={s.agent.name} size={48} /><div><h3>{s.agent.name}</h3><p>{s.agent.role}</p></div></header>
              <p className="muted"><MapPin size={14} />{s.agent.area}</p>
              {visible(s.agent.id) && <><dl><div><dt>Sales</dt><dd>{money(s.sales)}</dd></div><div><dt>Open deals</dt><dd>{s.open}</dd></div><div><dt>Listings</dt><dd>{s.listings}</dd></div><div><dt>Leads</dt><dd>{s.leads}</dd></div><div><dt>Completed</dt><dd>{s.closed}</dd></div><div><dt>Conversion</dt><dd>{s.conversion.toFixed(0)}%</dd></div></dl>
              <div className="progress-label"><span>Target {money(s.agent.target)}</span><strong>{s.attainment.toFixed(0)}%</strong></div>
              <span className="track"><span style={{ width: `${Math.min(100, s.attainment)}%` }} /></span></>}
            </a>
          ))}
        </div>
      )}
      {sel && (
        <Drawer title={sel.agent.name} subtitle={`${sel.agent.role} · joined ${fmtDate(sel.agent.joined)}`} onClose={() => go("agents")}>
          <div className="contact-lines"><span><Phone size={15} />{sel.agent.phone}</span><span><Mail size={15} />{sel.agent.email}</span></div>
          <dl className="facts">
            <div><dt>Closed sales</dt><dd>{money(sel.sales)}</dd></div>
            <div><dt>Deals won</dt><dd>{sel.closed}</dd></div>
            <div><dt>Win rate</dt><dd>{sel.winRate.toFixed(0)}%</dd></div>
            <div><dt>Leads assigned</dt><dd>{sel.leads}</dd></div>
            <div><dt>Lead conversion</dt><dd>{sel.conversion.toFixed(1)}%</dd></div>
            <div><dt>Open pipeline</dt><dd>{money(sel.pipeline)}</dd></div>
          </dl>
          <h3>Open deals</h3>
          {sel.open === 0 ? <p className="muted">No open deals.</p> : <ul className="mini">{openDeals(data.deals.filter((d) => d.agentId === id)).map((d) => <li key={d.id}><a href={`#deals-${d.id}`}>{d.client}</a><span>{money(d.value)} <Badge label={d.stage} /></span></li>)}</ul>}
          <h3>Listings</h3>
          {sel.listings === 0 ? <p className="muted">No listings assigned.</p> : <ul className="mini">{data.properties.filter((p) => p.agentId === id).map((p) => <li key={p.id}><a href={`#properties-${p.id}`}>{p.title}</a><span><Badge label={p.status} /></span></li>)}</ul>}
        </Drawer>
      )}
      {adding && <CreateForm kind="agent" onClose={() => setAdding(false)} />}
    </>
  );
}
