import { useState } from "react";
import { Plus } from "lucide-react";
import { useStore, useLookup } from "../store/store";
import { Badge, Button, ConfirmButton, Drawer, PageHeader, SearchInput, Select } from "../components/ui";
import { CreateForm } from "../components/forms";
import { DEAL_STAGES, DealStage } from "../types";
import { openDeals, sum } from "../lib/metrics";
import { period, wonIn } from "../lib/insights";
import { DealBoard } from "../components/DealBoard";
import { daysBetween, fmtDate, money, moneyFull, TODAY } from "../lib/format";
import { go } from "../lib/router";

export function Deals({ id }: { id?: string }) {
  const { data, moveDeal, remove, toast } = useStore();
  const { agent } = useLookup();
  const [q, setQ] = useState("");
  const [owner, setOwner] = useState("");
  const [closed, setClosed] = useState("90");
  const [adding, setAdding] = useState<DealStage | null>(null);

  const deals = data.deals.filter((d) => (!owner || d.agentId === owner) && `${d.client} ${d.title}`.toLowerCase().includes(q.trim().toLowerCase()));
  const visible = deals.filter((d) => !d.closedAt || closed === "all" || daysBetween(d.closedAt, TODAY) <= Number(closed));
  const open = openDeals(deals);
  const weighted = open.reduce((a, d) => a + (d.value * data.stageProbability[d.stage]) / 100, 0);
  const d = data.deals.find((x) => x.id === id);
  const move = (dealId: string, stage: DealStage) => { moveDeal(dealId, stage); toast(`Moved to ${stage}`); };

  return (
    <>
      <PageHeader title="Deals" subtitle="Drag a card to another column, or use its stage menu">
        <Button variant="primary" onClick={() => setAdding("New Opportunity")}><Plus size={16} />New deal</Button>
      </PageHeader>
      <div className="summary">
        <div><span>Open pipeline</span><strong>{money(sum(open))}</strong></div>
        <div><span>Weighted forecast</span><strong>{money(weighted)}</strong></div>
        <div><span>Open deals</span><strong>{open.length}</strong></div>
        <div><span>Won, last 12 months</span><strong>{money(sum(wonIn(deals, period("12m"))))}</strong></div>
      </div>
      <div className="card toolbar">
        <SearchInput value={q} onChange={setQ} placeholder="Search client or property" />
        <Select label="Agent" value={owner} onChange={setOwner} options={data.agents.map((a) => [a.id, a.name] as [string, string])} all="All agents" />
        <Select label="Closed deals shown" value={closed} onChange={setClosed} options={[["30", "Closed: last 30 days"], ["90", "Closed: last 90 days"], ["all", "Closed: all time"]]} />
      </div>

      <DealBoard deals={visible} onAdd={setAdding} />

      {d && (
        <Drawer title={d.client} subtitle={d.title} onClose={() => go("deals")}
          footer={<>
            <ConfirmButton onConfirm={() => { remove("deals", d.id); toast("Deal deleted"); go("deals"); }}>Delete</ConfirmButton>
            <span className="spacer" />
            {!d.stage.startsWith("Closed") && <><Button onClick={() => move(d.id, "Closed Lost")}>Mark lost</Button><Button variant="primary" onClick={() => move(d.id, "Closed Won")}>Mark won</Button></>}
          </>}>
          <div className="prop-price big"><strong>{moneyFull(d.value)}</strong><Badge label={d.stage} /></div>
          <dl className="facts">
            <div><dt>Stage</dt><dd><Select label="Stage" value={d.stage} onChange={(v) => move(d.id, v as DealStage)} options={DEAL_STAGES} /></dd></div>
            <div><dt>Win probability</dt><dd>{data.stageProbability[d.stage]}%</dd></div>
            <div><dt>Agent</dt><dd>{agent(d.agentId)?.name}</dd></div>
            <div><dt>Commission ({data.agency.commission}%)</dt><dd>{moneyFull((d.value * data.agency.commission) / 100)}</dd></div>
            <div><dt>Opened</dt><dd>{fmtDate(d.createdAt)}</dd></div>
            <div><dt>{d.closedAt ? "Closed" : "Expected close"}</dt><dd>{fmtDate(d.closedAt ?? d.expectedClose)}</dd></div>
          </dl>
          <h3>Property</h3>
          <p><a className="link" href={`#properties-${d.propertyId}`}>{d.title}</a></p>
        </Drawer>
      )}
      {adding && <CreateForm kind="deal" preset={{ stage: adding }} onClose={() => setAdding(null)} />}
    </>
  );
}
