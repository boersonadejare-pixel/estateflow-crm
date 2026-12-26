import { useState } from "react";
import { Copy } from "lucide-react";
import { useStore } from "../store/store";
import { Button, Card, EmptyState, Modal, PageHeader, Person, Segmented } from "../components/ui";
import { BarList, C1, C2, TimeChart } from "../components/charts";
import { agentStats, bySource, conversion, inRange, monthLabels, monthlyConverted, monthlyLeads, monthlySales, sum, won } from "../lib/metrics";
import { money, pct } from "../lib/format";
import { go } from "../lib/router";
import { LEAD_STATUSES, PROPERTY_TYPES } from "../types";

export function Reports() {
  const { data, toast, me, isAdmin } = useStore();
  const [range, setRange] = useState<"3 months" | "6 months" | "12 months">("12 months");
  const [csv, setCsv] = useState("");
  const n = parseInt(range);
  const leads = data.leads.filter((l) => inRange(l.createdAt, n));
  const closed = won(data.deals).filter((d) => inRange(d.closedAt, n));
  const lost = data.deals.filter((d) => d.stage === "Closed Lost" && inRange(d.closedAt, n));
  const stats = agentStats(data, n).filter((s) => isAdmin || s.agent.id === me.id);

  // Cumulative funnel: everyone at a later stage also passed the earlier ones.
  const reached = (from: string[]) => leads.filter((l) => from.includes(l.status)).length;
  const funnel = [
    ["All leads", leads.length],
    ["Contacted", leads.filter((l) => l.status !== "New").length],
    ["Qualified", reached(["Qualified", "Nurturing", "Converted"])],
    ["Converted", reached(["Converted"])],
  ] as const;

  const exportCsv = async () => {
    const text = [["Agent", "Sales (NGN)", "Deals won", "Win rate %", "Leads", "Conversion %"],
      ...stats.map((s) => [s.agent.name, s.sales, s.closed, s.winRate.toFixed(1), s.leads, s.conversion.toFixed(1)])].map((r) => r.join(",")).join("\n");
    try { await navigator.clipboard.writeText(text); toast("Agent report copied as CSV"); }
    catch { setCsv(text); }
  };

  return (
    <>
      <PageHeader title="Reports" subtitle="Sales, conversion, agent and property performance">
        <Segmented value={range} onChange={setRange} options={["3 months", "6 months", "12 months"]} />
        <Button onClick={exportCsv}><Copy size={15} />Copy CSV</Button>
      </PageHeader>
      <div className="summary">
        <div><span>Sales value</span><strong>{money(sum(closed))}</strong></div>
        <div><span>Average deal</span><strong>{closed.length ? money(sum(closed) / closed.length) : "–"}</strong></div>
        <div><span>Deal win rate</span><strong>{pct(closed.length, closed.length + lost.length).toFixed(0)}%</strong></div>
        <div><span>Lead conversion</span><strong>{conversion(leads).toFixed(1)}%</strong></div>
      </div>
      <div className="grid cols-2">
        <Card title="Sales value" subtitle="Closed-won by month">
          <TimeChart label="Sales by month" format={money} labels={monthLabels(n)} series={[{ name: "Sales", values: monthlySales(data.deals, n), color: C1, type: "bar" }]} />
        </Card>
        <Card title="Lead volume and conversion" subtitle="By month the lead was added">
          <TimeChart label="Leads and conversions by month" labels={monthLabels(n)} series={[
            { name: "New leads", values: monthlyLeads(data.leads, n), color: C1, type: "line" },
            { name: "Converted", values: monthlyConverted(data.leads, n), color: C2, type: "line" }]} />
        </Card>
        <Card title="Conversion funnel" subtitle={`${leads.filter((l) => l.status === LEAD_STATUSES[5]).length} leads lost in this period`}>
          <BarList rows={funnel.map(([label, v]) => ({ label, value: v, display: String(v), note: `${pct(v, leads.length).toFixed(0)}%` }))} />
        </Card>
        <Card title="Conversion by source" flush>
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Source</th><th>Leads</th><th>Converted</th><th>Rate</th></tr></thead>
            <tbody>{bySource(leads).map((s) => <tr key={s.source}><td>{s.source}</td><td>{s.total}</td><td>{s.converted}</td><td><strong>{s.rate.toFixed(1)}%</strong></td></tr>)}</tbody>
          </table></div>
        </Card>
      </div>
      <Card title={isAdmin ? "Agent performance" : "Your performance"} subtitle={`Attainment is measured against ${n} months of each annual target`} flush>
        <div className="table-wrap"><table className="table">
          <thead><tr><th>Agent</th><th>Sales</th><th>Deals won</th><th>Win rate</th><th>Leads</th><th>Conversion</th><th>Target attainment</th></tr></thead>
          <tbody>{stats.map((s) => (
            <tr key={s.agent.id} onClick={() => go("agents", s.agent.id)}>
              <td><a href={`#agents-${s.agent.id}`}><Person name={s.agent.name} /></a></td>
              <td><strong>{money(s.sales)}</strong></td><td>{s.closed}</td><td>{s.winRate.toFixed(0)}%</td><td>{s.leads}</td><td>{s.conversion.toFixed(1)}%</td>
              <td><span className="attain"><span className="track"><span style={{ width: `${Math.min(100, s.attainment)}%` }} /></span>{s.attainment.toFixed(0)}%</span></td>
            </tr>
          ))}</tbody>
        </table></div>
      </Card>
      <div className="grid cols-2">
        <Card title="Sales by property type">
          {closed.length === 0 ? <EmptyState title="No sales in this period" hint="Choose a longer range." /> : (
            <BarList rows={PROPERTY_TYPES.map((t) => { const v = sum(closed.filter((d) => data.properties.find((p) => p.id === d.propertyId)?.type === t)); return { label: t, value: v, display: money(v) }; }).filter((r) => r.value).sort((a, b) => b.value - a.value)} />
          )}
        </Card>
        <Card title="Most viewed properties" subtitle="All time">
          <BarList rows={[...data.properties].sort((a, b) => b.views - a.views).slice(0, 6).map((p) => ({ label: p.title, value: p.views, display: `${p.views.toLocaleString()} views`, note: `${p.enquiries} enquiries`, onClick: () => go("properties", p.id) }))} />
        </Card>
      </div>
      {csv && <Modal title="Copy report" subtitle="Select all and copy." onClose={() => setCsv("")}><textarea className="csv" rows={10} readOnly value={csv} onFocus={(e) => e.target.select()} autoFocus /></Modal>}
    </>
  );
}
