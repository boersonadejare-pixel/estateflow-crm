import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useStore, useLookup } from "../store/store";
import { Avatar, Badge, Button, EmptyState, PageHeader, SearchInput, Segmented, Select } from "../components/ui";
import { CreateForm } from "../components/forms";
import { PRIORITIES, Task } from "../types";
import { relDay, TODAY } from "../lib/format";

export function Tasks() {
  const { data, update, remove, add, toast } = useStore();
  const { agent } = useLookup();
  const [q, setQ] = useState("");
  const [priority, setPriority] = useState("");
  const [owner, setOwner] = useState("");
  const [view, setView] = useState<"Open" | "Completed" | "All">("Open");
  const [adding, setAdding] = useState(false);
  const [deleted, setDeleted] = useState<Task | null>(null);

  const rows = data.tasks.filter((t) => (!priority || t.priority === priority) && (!owner || t.agentId === owner) && (view === "All" || t.done === (view === "Completed")) && `${t.title} ${t.related ?? ""}`.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => a.due.localeCompare(b.due));
  const groups: [string, Task[]][] = [
    ["Overdue", rows.filter((t) => !t.done && t.due < TODAY)],
    ["Due today", rows.filter((t) => !t.done && t.due === TODAY)],
    ["Upcoming", rows.filter((t) => !t.done && t.due > TODAY)],
    ["Completed", rows.filter((t) => t.done)],
  ];
  const doneCount = data.tasks.filter((t) => t.done).length;

  return (
    <>
      <PageHeader title="Tasks" subtitle={`${doneCount} of ${data.tasks.length} completed`}>
        <Button variant="primary" onClick={() => setAdding(true)}><Plus size={16} />Add task</Button>
      </PageHeader>
      <div className="card toolbar">
        <SearchInput value={q} onChange={setQ} placeholder="Search tasks" />
        <Select label="Priority" value={priority} onChange={setPriority} options={PRIORITIES} all="Any priority" />
        <Select label="Agent" value={owner} onChange={setOwner} options={data.agents.map((a) => [a.id, a.name] as [string, string])} all="All agents" />
        <Segmented value={view} onChange={setView} options={["Open", "Completed", "All"]} />
      </div>
      {deleted && (
        <div className="undo"><span>Deleted “{deleted.title}”</span><Button size="sm" onClick={() => { add("tasks", deleted); setDeleted(null); }}>Undo</Button></div>
      )}
      {rows.length === 0 && <div className="card"><EmptyState title="You're all caught up" hint="No tasks match this view." action={<Button onClick={() => setAdding(true)}>Add task</Button>} /></div>}
      {groups.filter(([, l]) => l.length).map(([name, list]) => (
        <section key={name} className="card task-group">
          <h2 className={name === "Overdue" ? "danger" : ""}>{name}<em>{list.length}</em></h2>
          <ul>
            {list.map((t) => (
              <li key={t.id} className={t.done ? "done" : ""}>
                <input type="checkbox" id={`c-${t.id}`} checked={t.done} onChange={() => { update("tasks", t.id, { done: !t.done }, t.done ? undefined : `Completed: ${t.title}`); if (!t.done) toast("Task completed"); }} />
                <label htmlFor={`c-${t.id}`}><strong>{t.title}</strong>{t.related && <small>{t.related}</small>}</label>
                <Badge label={t.priority} />
                <span className="due">{relDay(t.due)}</span>
                <span title={agent(t.agentId)?.name}><Avatar name={agent(t.agentId)?.name ?? "?"} size={28} /></span>
                <button type="button" className="icon-btn" aria-label={`Delete ${t.title}`} onClick={() => { setDeleted(t); remove("tasks", t.id); }}><Trash2 size={15} /></button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {adding && <CreateForm kind="task" onClose={() => setAdding(false)} />}
    </>
  );
}
