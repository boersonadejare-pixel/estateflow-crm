import { ReactNode, useState } from "react";
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Building2, CalendarPlus, Check, CheckCircle2, Copy, Eye, Handshake, MapPin, MessageSquare, Percent, Plus, UserCheck, UserPlus, Wallet } from "lucide-react";
import { useStore, useLookup } from "../store/store";
import { Avatar, Badge, Button, Card, EmptyState, Person, SearchInput, Select } from "../components/ui";
import { BarList, C1, C2, Sparkline, TimeChart } from "../components/charts";
import { CreateForm, FormKind, Values } from "../components/forms";
import { DealBoard } from "../components/DealBoard";
import { PropertyArt } from "../components/PropertyArt";
import { attention, change, interactions, interestedProperty, isOpen, lastContact, LEAD_STAGES, leadStage, leadsIn, period, rate, RangeKey, RANGES, total, within, wonIn, Span } from "../lib/insights";
import { addDays, daysBetween, fmtDate, fmtShort, money, relDay, TODAY } from "../lib/format";
import { go } from "../lib/router";
import { useWorkspace } from "../lib/workspace";
import { Lead, LEAD_SOURCES, Property, PropertyType } from "../types";

const CATEGORIES: [string, PropertyType[]][] = [
  ["All", []], ["Apartments", ["Apartment", "Penthouse"]], ["Houses", ["Detached Duplex", "Terrace"]], ["Commercial", ["Commercial"]], ["Land", ["Land"]],
];
let savedRange: RangeKey = "6m"; // kept while moving between pages

function Trend({ value, points }: { value: number | null; points?: boolean }) {
  if (value === null) return <span className="trend flat">No earlier data</span>;
  const flat = Math.abs(value) < 0.5;
  return (
    <span className={`trend ${flat ? "flat" : value > 0 ? "up" : "down"}`}>
      {!flat && (value > 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />)}
      {points ? `${value > 0 ? "+" : ""}${value.toFixed(1)} pts` : `${value > 0 ? "+" : ""}${value.toFixed(0)}%`}
    </span>
  );
}

function ActionList({ title, count, more, empty, children }: { title: string; count: number; more: string; empty: string; children: ReactNode }) {
  return (
    <Card title={`${title} (${count})`} action={<button type="button" className="link" onClick={() => go(more)}>View all</button>} flush>
      {count === 0 ? <p className="quiet"><CheckCircle2 size={16} />{empty}</p> : <ul className="rows">{children}</ul>}
    </Card>
  );
}

export function Overview() {
  const { data, me, isAdmin, live, update, toast } = useStore();
  const { agent } = useLookup();
  const { canSwitch, openDemo } = useWorkspace();
  const [range, setRangeState] = useState<RangeKey>(savedRange);
  const setRange = (r: string) => { savedRange = r as RangeKey; setRangeState(savedRange); };
  const [form, setForm] = useState<{ kind: FormKind; preset?: Values } | null>(null);
  const [category, setCategory] = useState("All");
  const [allProperties, setAllProperties] = useState(false);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [source, setSource] = useState("");

  const p = period(range);
  const count = <T,>(items: T[], date: (x: T) => string, s: Span) => items.filter((x) => within(date(x), s)).length;
  const series = (f: (s: Span) => number) => p.buckets.map(f);
  const labels = p.buckets.map((b) => b.label);

  const leadsNow = leadsIn(data.leads, p), leadsBefore = leadsIn(data.leads, p.prev);
  const salesNow = wonIn(data.deals, p), salesBefore = wonIn(data.deals, p.prev);
  const clients = data.contacts.filter((c) => c.status === "Active");
  const available = data.properties.filter((x) => x.status === "Available");
  const open = data.deals.filter(isOpen);
  const flagged = attention(data);
  const newClients = count(data.contacts, (c) => c.since, p), newListings = count(data.properties, (x) => x.listedAt, p), newDeals = count(data.deals, (d) => d.createdAt, p);

  const kpis = [
    { label: "Total leads", icon: UserPlus, value: String(leadsNow.length), trend: change(leadsNow.length, leadsBefore.length), note: `New in the period. ${data.leads.length} on record.`, spark: series((s) => leadsIn(data.leads, s).length), to: "leads" },
    { label: "Active clients", icon: UserCheck, value: String(clients.length), trend: change(newClients, count(data.contacts, (c) => c.since, p.prev)), note: `${newClients} contacts added. Trend compares additions.`, spark: series((s) => count(data.contacts, (c) => c.since, s)), to: "contacts" },
    { label: "Available properties", icon: Building2, value: String(available.length), trend: change(newListings, count(data.properties, (x) => x.listedAt, p.prev)), note: `${newListings} new listings. Trend compares listings added.`, spark: series((s) => count(data.properties, (x) => x.listedAt, s)), to: "properties" },
    { label: "Active deals", icon: Handshake, value: String(open.length), trend: change(newDeals, count(data.deals, (d) => d.createdAt, p.prev)), note: `${money(total(open))} open. Trend compares deals opened.`, spark: series((s) => count(data.deals, (d) => d.createdAt, s)), to: "deals" },
    { label: "Total sales value", icon: Wallet, value: money(total(salesNow)), trend: change(total(salesNow), total(salesBefore)), note: `${salesNow.length} sale${salesNow.length === 1 ? "" : "s"} closed in the period.`, spark: series((s) => total(wonIn(data.deals, s))), to: "reports" },
    { label: "Lead conversion rate", icon: Percent, value: `${rate(leadsNow).toFixed(1)}%`, trend: leadsBefore.length ? rate(leadsNow) - rate(leadsBefore) : null, points: true, note: "Share of the period's leads now clients.", spark: series((s) => rate(leadsIn(data.leads, s))), to: "reports" },
  ];

  // Today's work
  const viewings = data.appointments.filter((a) => a.type === "Viewing" && a.status === "Scheduled" && a.date >= TODAY).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const followAppts = data.appointments.filter((a) => (a.type === "Call" || a.type === "Follow-up") && a.status === "Scheduled" && a.date === TODAY).sort((a, b) => a.time.localeCompare(b.time));
  const followTasks = data.tasks.filter((t) => !t.done && t.due === TODAY);
  const overdue = data.tasks.filter((t) => !t.done && t.due < TODAY).sort((a, b) => a.due.localeCompare(b.due));
  const followCount = followAppts.length + followTasks.length;

  const salesChange = change(total(salesNow), total(salesBefore));
  const summary = [
    salesNow.length ? `${money(total(salesNow))} closed from ${salesNow.length} sale${salesNow.length === 1 ? "" : "s"} in the ${p.label}${salesChange === null || Math.abs(salesChange) < 0.5 ? "" : `, ${salesChange > 0 ? "up" : "down"} ${Math.abs(salesChange).toFixed(0)}% on the period before`}.` : `No sales closed in the ${p.label} yet.`,
    `${flagged.length} deal${flagged.length === 1 ? "" : "s"} need${flagged.length === 1 ? "s" : ""} attention and ${followCount} follow-up${followCount === 1 ? " is" : "s are"} due today.`,
  ].join(" ");
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  // Analytics
  const monthlyTarget = data.agents.filter((a) => isAdmin || a.id === me.id).reduce((a, x) => a + x.target, 0) / 12;
  const targets = p.buckets.map((b) => Math.round((monthlyTarget * (daysBetween(b.start, b.end) + 1)) / 30.44));
  const shift = daysBetween(p.prev.start, p.start);
  const before = (b: Span): Span => ({ start: addDays(b.start, -shift), end: addDays(b.end, -shift) });
  const byCategory = CATEGORIES.slice(1).map(([label, types]) => {
    const listings = data.properties.filter((x) => types.includes(x.type));
    const value = leadsNow.filter((l) => { const x = interestedProperty(data, l); return x && types.includes(x.type); }).length;
    return { label, value, display: `${value}`, note: `${listings.length} listing${listings.length === 1 ? "" : "s"}`, onClick: () => { setCategory(label); document.getElementById("portfolio")?.scrollIntoView({ behavior: "smooth" }); } };
  });

  // Portfolio, ranked by enquiries in the selected period
  const enquiries = new Map<string, number>();
  leadsNow.forEach((l) => { const x = interestedProperty(data, l); if (x) enquiries.set(x.id, (enquiries.get(x.id) ?? 0) + 1); });
  const types = CATEGORIES.find((c) => c[0] === category)![1];
  const portfolio = data.properties.filter((x) => !types.length || types.includes(x.type))
    .sort((a, b) => (enquiries.get(b.id) ?? 0) - (enquiries.get(a.id) ?? 0) || b.enquiries - a.enquiries);
  const shownProperties: Property[] = allProperties ? portfolio : portfolio.slice(0, 4);

  // Recent leads
  const matches = data.leads.filter((l) => (!status || leadStage(data, l) === status) && (!source || l.source === source) &&
    `${l.name} ${l.email} ${l.phone} ${interestedProperty(data, l)?.title ?? ""}`.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const copyPhone = (l: Lead) => {
    const fallback = () => toast(`${l.name}: ${l.phone}`);
    navigator.clipboard?.writeText(l.phone).then(() => toast(`Copied ${l.phone}`), fallback) ?? fallback();
  };
  const followUp = (l: Lead) => setForm({ kind: "appointment", preset: { ...(l.contactId ? { contactId: l.contactId } : { leadId: l.id }), agentId: l.agentId, title: `Follow-up with ${l.name}`, type: "Follow-up", ...(l.propertyId ? { propertyId: l.propertyId } : {}) } });

  const closedInRange = data.deals.filter((d) => isOpen(d) || within(d.closedAt, p));
  const recentContact = interactions(data).slice(0, 6);
  const topAgents = data.agents.map((a) => {
    const sold = salesNow.filter((d) => d.agentId === a.id);
    return { label: a.name, value: total(sold), display: money(total(sold)), note: `${sold.length} closed · ${rate(leadsNow.filter((l) => l.agentId === a.id)).toFixed(0)}% conversion`, onClick: () => go("agents", a.id) };
  }).sort((a, b) => b.value - a.value);

  return (
    <>
      <header className="hello">
        <div>
          <p className="hello-date">{fmtDate(TODAY, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
          <h1>{greeting}, {me.name.split(" ")[0]}</h1>
          <p>{summary}</p>
        </div>
        <div className="hello-actions">
          <Select label="Date range" value={range} onChange={setRange} options={RANGES.map(([k, l]) => [k, l] as [string, string])} />
          <Button onClick={() => setForm({ kind: "property" })}><Building2 size={15} />Add property</Button>
          <Button variant="primary" onClick={() => setForm({ kind: "lead" })}><Plus size={16} />Add lead</Button>
        </div>
      </header>

      {canSwitch && live && !data.leads.length && !data.deals.length && (
        <div className="notice onboarding">
          <span><b>Your live workspace has no leads or deals yet.</b> Add your first records, or see how EstateFlow looks in daily use.</span>
          <Button onClick={openDemo}>Open demo workspace</Button>
        </div>
      )}

      <div className="kpis">
        {kpis.map(({ label, icon: Icon, value, trend, points, note, spark, to }) => (
          <button type="button" key={label} className="kpi" onClick={() => go(to)}>
            <span className="kpi-top"><Icon size={16} />{label}</span>
            <span className="kpi-mid"><strong>{value}</strong><Sparkline values={spark} label={`${label} trend, ${p.unit.toLowerCase()}`} /></span>
            <span className="kpi-compare"><Trend value={trend} points={points} /> {trend !== null && <small>vs previous period</small>}</span>
            <small className="kpi-note">{note}</small>
          </button>
        ))}
      </div>

      <div className="grid cols-3">
        <ActionList title="Upcoming viewings" count={viewings.length} more="appointments" empty="No viewings booked. Schedule one from a lead.">
          {viewings.slice(0, 4).map((a) => (
            <li key={a.id}>
              <time><b>{a.time}</b><small>{relDay(a.date)}</small></time>
              <span><a href={a.propertyId ? `#properties-${a.propertyId}` : "#appointments"}>{data.properties.find((x) => x.id === a.propertyId)?.title ?? a.title}</a><small>{a.client} · {agent(a.agentId)?.name}</small></span>
            </li>
          ))}
        </ActionList>
        <ActionList title="Follow-ups due today" count={followCount} more="tasks" empty="Nothing left to follow up today.">
          {followAppts.map((a) => (
            <li key={a.id}>
              <time><b>{a.time}</b><small>{a.type}</small></time>
              <span><a href="#appointments">{a.title}</a><small>{a.client} · {agent(a.agentId)?.name}</small></span>
              <button type="button" className="icon-btn" aria-label={`Mark "${a.title}" completed`} title="Mark completed" onClick={() => { update("appointments", a.id, { status: "Completed" }); toast("Marked completed"); }}><Check size={15} /></button>
            </li>
          ))}
          {followTasks.map((t) => (
            <li key={t.id}>
              <time><b>Today</b><small>Task</small></time>
              <span><a href="#tasks">{t.title}</a><small>{t.related ? `${t.related} · ` : ""}{agent(t.agentId)?.name}</small></span>
              <button type="button" className="icon-btn" aria-label={`Mark "${t.title}" done`} title="Mark done" onClick={() => { update("tasks", t.id, { done: true }); toast("Task completed"); }}><Check size={15} /></button>
            </li>
          ))}
        </ActionList>
        <ActionList title="Overdue tasks" count={overdue.length} more="tasks" empty="No overdue tasks.">
          {overdue.slice(0, 4).map((t) => (
            <li key={t.id}>
              <time><b className="down">{daysBetween(t.due, TODAY)}d</b><small>late</small></time>
              <span><a href="#tasks">{t.title}</a><small>{t.priority} priority · {agent(t.agentId)?.name}</small></span>
              <button type="button" className="icon-btn" aria-label={`Mark "${t.title}" done`} title="Mark done" onClick={() => { update("tasks", t.id, { done: true }); toast("Task completed"); }}><Check size={15} /></button>
            </li>
          ))}
        </ActionList>
      </div>

      <div className="grid cols-2">
        <Card title="Lead acquisition" subtitle={`${p.unit} new leads, and how many of them are now clients`}>
          <TimeChart label="Lead acquisition" labels={labels} series={[
            { name: "New leads", values: series((s) => leadsIn(data.leads, s).length), color: C1, type: "bar" },
            { name: "Converted", values: series((s) => leadsIn(data.leads, s).filter((l) => l.status === "Converted").length), color: C2, type: "line" },
          ]} />
        </Card>
        <Card title="Lead conversion performance" subtitle="Conversion rate by lead date. Recent leads are still being worked.">
          <TimeChart label="Lead conversion rate" format={(v) => `${Math.round(v)}%`} labels={labels} series={[
            { name: "This period", values: series((s) => rate(leadsIn(data.leads, s))), color: C1, type: "line" },
            { name: "Previous period", values: p.buckets.map((b) => rate(leadsIn(data.leads, before(b)))), color: C2, type: "line" },
          ]} />
        </Card>
        <Card title="Sales revenue" subtitle={`${p.unit} closed-won value against ${isAdmin ? "team" : "your"} target`}>
          {!salesNow.length && !monthlyTarget ? <EmptyState title="No sales or targets yet" hint="Closed-won deals appear here. Set agent targets to compare against them." /> : <TimeChart label="Sales revenue against target" format={money} labels={labels} series={[
            { name: "Revenue", values: series((s) => total(wonIn(data.deals, s))), color: C1, type: "bar" },
            { name: "Target", values: targets, color: C2, type: "target" },
          ]} />}
        </Card>
        <Card title="Listing performance" subtitle={`Enquiries by property category, ${p.label}`}>
          {byCategory.every((r) => r.value === 0)
            ? <EmptyState title="No listing enquiries in this period" hint="Enquiries appear once leads are linked to a viewing or deal." />
            : <BarList rows={byCategory} />}
        </Card>
      </div>

      <section id="portfolio" className="section">
        <header className="section-head">
          <div><h2>Property performance</h2><p>Ranked by enquiries in the {p.label}</p></div>
          <div className="segmented" role="group" aria-label="Property category">
            {CATEGORIES.map(([c]) => <button type="button" key={c} className={c === category ? "on" : ""} aria-pressed={c === category} onClick={() => setCategory(c)}>{c}</button>)}
          </div>
        </header>
        {portfolio.length === 0 ? (
          <div className="card"><EmptyState title="No properties in this category" hint="Add a listing to start tracking enquiries." action={<Button onClick={() => setForm({ kind: "property" })}>Add property</Button>} /></div>
        ) : (
          <div className="listing-grid">
            {shownProperties.map((x) => (
              <a key={x.id} className="listing card" href={`#properties-${x.id}`}>
                <div className="listing-img"><PropertyArt property={x} /><Badge label={x.status} /></div>
                <div className="listing-body">
                  <small>{x.type} · For {x.listing === "Rent" ? "rent" : "sale"}{x.beds > 0 && ` · ${x.beds} bed`}</small>
                  <h3>{x.title}</h3>
                  <p><MapPin size={13} />{x.location}</p>
                  <strong>{money(x.price)}{x.listing === "Rent" && <small> per year</small>}</strong>
                  <footer>
                    <span><Avatar name={agent(x.agentId)?.name ?? "?"} size={22} />{agent(x.agentId)?.name ?? "Unassigned"}</span>
                    <span title={`Enquiries in the ${p.label}`}><MessageSquare size={14} /><b>{enquiries.get(x.id) ?? 0}</b> enquiries</span>
                  </footer>
                </div>
              </a>
            ))}
          </div>
        )}
        <div className="section-foot">
          {portfolio.length > 4 && <Button size="sm" onClick={() => setAllProperties(!allProperties)}>{allProperties ? "Show top four" : `Show all ${portfolio.length}`}</Button>}
          <button type="button" className="link" onClick={() => go("properties")}>Open property register</button>
        </div>
      </section>

      <section className="section">
        <header className="section-head">
          <div><h2>Sales pipeline</h2><p>All open deals, with deals closed in the {p.label}. Drag a card or use its stage menu.</p></div>
          <Button size="sm" onClick={() => go("deals")}>Open full board</Button>
        </header>
        <DealBoard deals={closedInRange} limit={3} onAdd={(stage) => setForm({ kind: "deal", preset: { stage } })} />
      </section>

      <Card title="Recent leads" subtitle={`${matches.length} of ${data.leads.length} leads, newest first`} action={<Button size="sm" onClick={() => go("leads")}>View all leads</Button>} flush>
        <div className="toolbar">
          <SearchInput value={q} onChange={setQ} placeholder="Search name, contact or property" />
          <Select label="Lead status" value={status} onChange={setStatus} options={LEAD_STAGES} all="All statuses" />
          <Select label="Lead source" value={source} onChange={setSource} options={LEAD_SOURCES} all="All sources" />
          {(q || status || source) && <Button variant="ghost" onClick={() => { setQ(""); setStatus(""); setSource(""); }}>Clear</Button>}
        </div>
        {matches.length === 0 ? <EmptyState title={data.leads.length ? "No leads match" : "No leads yet"} hint={data.leads.length ? "Try a different search or filter." : "Add your first lead to see it here."} /> : (
          <div className="table-wrap">
            <table className="table stack leads-table">
              <thead><tr><th>Lead</th><th>Contact</th><th>Source</th><th>Interested property</th><th>Agent</th><th>Status</th><th>Added · last contact</th><th><span className="sr-only">Quick actions</span></th></tr></thead>
              <tbody>
                {matches.slice(0, 7).map((l) => {
                  const x = interestedProperty(data, l);
                  return (
                    <tr key={l.id} onClick={(e) => { if (!(e.target as HTMLElement).closest("a, button")) go("leads", l.id); }}>
                      <td data-l="Lead"><a href={`#leads-${l.id}`}><Person name={l.name} /></a>{l.isTest && <span className="badge tone-violet test-mark">Test</span>}</td>
                      <td data-l="Contact"><span className="two">{l.phone}<small>{l.email}</small></span></td>
                      <td data-l="Source">{l.source}</td>
                      <td data-l="Property">{x ? <a className="cell-link" href={`#properties-${x.id}`}>{x.title}</a> : <span className="two">{l.interest ?? "Any type"}<small>{l.location}</small></span>}</td>
                      <td data-l="Agent">{agent(l.agentId)?.name}</td>
                      <td data-l="Status"><Badge label={leadStage(data, l)} /></td>
                      <td data-l="Added"><span className="two">{fmtShort(l.createdAt)}<small>{lastContact(data, l) ? `Contact: ${relDay(lastContact(data, l)!)}` : "Not contacted"}</small></span></td>
                      <td data-l="Actions">
                        <span className="quick">
                          <button type="button" className="icon-btn" onClick={() => copyPhone(l)} aria-label={`Copy ${l.name}'s phone number`} title="Copy phone number"><Copy size={15} /></button>
                          <button type="button" className="icon-btn" onClick={() => followUp(l)} aria-label={`Schedule follow-up with ${l.name}`} title="Schedule follow-up"><CalendarPlus size={15} /></button>
                          <button type="button" className="icon-btn" disabled={l.status !== "New"} onClick={() => { update("leads", l.id, { status: "Contacted" }, `${l.name} marked Contacted`); toast(`${l.name} marked contacted`); }} aria-label={`Mark ${l.name} contacted`} title={l.status === "New" ? "Mark contacted" : "Already contacted"}><Check size={15} /></button>
                          <a className="icon-btn" href={`#leads-${l.id}`} aria-label={`Open ${l.name}`} title="Open lead"><Eye size={15} /></a>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className={`grid ${isAdmin ? "cols-3" : "cols-2"}`}>
        <Card title={`Deals requiring attention (${flagged.length})`} flush>
          {flagged.length === 0 ? <p className="quiet"><CheckCircle2 size={16} />Every open deal is on schedule.</p> : (
            <ul className="rows">
              {flagged.slice(0, 5).map(({ deal: d, reason, tone }) => (
                <li key={d.id}>
                  <i className={`flag tone-${tone}`}><AlertTriangle size={14} /></i>
                  <span><a href={`#deals-${d.id}`}>{d.client}</a><small>{reason} · {d.stage}</small></span>
                  <b>{money(d.value)}</b>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Recent customer interactions" flush>
          {recentContact.length === 0 ? <p className="quiet"><MessageSquare size={16} />Notes and completed appointments will appear here.</p> : (
            <ul className="rows">
              {recentContact.map((x, i) => (
                <li key={i}>
                  <Avatar name={x.who} size={28} />
                  <span><a href={`#${x.link}`}>{x.who}</a><small>{x.kind}: {x.text}</small></span>
                  <small className="when">{relDay(x.date)}</small>
                </li>
              ))}
            </ul>
          )}
        </Card>
        {isAdmin && (
          <Card title="Agent sales performance" subtitle={`Closed sales, ${p.label}`}>
            {topAgents.every((a) => a.value === 0) ? <EmptyState title="No closed sales in this period" hint="Try a longer date range." /> : <BarList rows={topAgents} />}
          </Card>
        )}
      </div>

      {form && <CreateForm key={form.kind} kind={form.kind} preset={form.preset} onClose={() => setForm(null)} />}
    </>
  );
}
