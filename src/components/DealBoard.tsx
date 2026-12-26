import { useState } from "react";
import { Clock, Plus } from "lucide-react";
import { useLookup, useStore } from "../store/store";
import { Avatar, Select } from "./ui";
import { Deal, DEAL_STAGES, DealStage } from "../types";
import { fmtShort, money, relDay } from "../lib/format";
import { lastActivity, total } from "../lib/insights";
import { go } from "../lib/router";

/** Kanban board used by the Deals page and the dashboard. `limit` caps the cards shown per column. */
export function DealBoard({ deals, limit, onAdd }: { deals: Deal[]; limit?: number; onAdd: (stage: DealStage) => void }) {
  const { data, moveDeal, toast } = useStore();
  const { agent } = useLookup();
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<DealStage | null>(null);
  const move = (id: string, stage: DealStage) => { moveDeal(id, stage); toast(`Moved to ${stage}`); };

  return (
    <div className="kanban">
      {DEAL_STAGES.map((stage, n) => {
        const list = deals.filter((x) => x.stage === stage)
          .map((deal) => ({ deal, last: lastActivity(data, deal) }))
          .sort((a, b) => b.last.date.localeCompare(a.last.date));
        const shown = limit ? list.slice(0, limit) : list;
        return (
          <section key={stage} className={`column stage-${n} ${over === stage ? "over" : ""}`} aria-label={stage}
            onDragOver={(e) => { e.preventDefault(); setOver(stage); }}
            onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null); }}
            onDrop={(e) => { e.preventDefault(); const id = e.dataTransfer.getData("text/plain") || drag; if (id && data.deals.find((x) => x.id === id)?.stage !== stage) move(id, stage); setOver(null); setDrag(null); }}>
            <header>
              <h3>{stage}<em>{list.length}</em></h3>
              <button type="button" className="icon-btn" onClick={() => onAdd(stage)} aria-label={`Add deal to ${stage}`} title="Add deal"><Plus size={15} /></button>
              <small>{money(total(list.map((x) => x.deal)))}</small>
            </header>
            <div className="column-body">
              {list.length === 0 && <p className="drop-hint">Drop a deal here</p>}
              {shown.map(({ deal: x, last }) => (
                <article key={x.id} className={`deal ${drag === x.id ? "dragging" : ""}`} draggable
                  onDragStart={(e) => { e.dataTransfer.setData("text/plain", x.id); setDrag(x.id); }} onDragEnd={() => { setDrag(null); setOver(null); }}>
                  <a className="deal-client" href={`#deals-${x.id}`}>{x.client}</a>
                  <p>{x.title}</p>
                  <strong>{money(x.value)}</strong>
                  <span className="deal-agent"><Avatar name={agent(x.agentId)?.name ?? "?"} size={20} />{agent(x.agentId)?.name ?? "Unassigned"}</span>
                  <span className="deal-due">{x.closedAt ? "Closed" : "Due"} {fmtShort(x.closedAt ?? x.expectedClose)}</span>
                  <span className="deal-last" title="Last activity"><Clock size={12} />{last.text} · {relDay(last.date)}</span>
                  <Select label={`Stage for ${x.client}`} value={x.stage} onChange={(v) => move(x.id, v as DealStage)} options={DEAL_STAGES} />
                </article>
              ))}
              {shown.length < list.length && <button type="button" className="link more" onClick={() => go("deals")}>{list.length - shown.length} more on the board</button>}
            </div>
          </section>
        );
      })}
    </div>
  );
}
