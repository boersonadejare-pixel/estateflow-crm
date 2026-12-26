import { useState } from "react";
import { Check, ChevronLeft, ChevronRight, Clock, MapPin, Plus, X } from "lucide-react";
import { useStore, useLookup } from "../store/store";
import { Badge, Button, Card, EmptyState, PageHeader, Segmented, Select } from "../components/ui";
import { CreateForm } from "../components/forms";
import { Appointment, APPOINTMENT_TYPES } from "../types";
import { fmtDate, isoDate, parseDate, TODAY } from "../lib/format";

export function Appointments() {
  const { data, update, toast } = useStore();
  const { agent, property } = useLookup();
  const now = parseDate(TODAY);
  const [month, setMonth] = useState(new Date(now.getFullYear(), now.getMonth(), 1));
  const [day, setDay] = useState<string | null>(null);
  const [type, setType] = useState("");
  const [owner, setOwner] = useState("");
  const [tab, setTab] = useState<"Upcoming" | "Past">("Upcoming");
  const [adding, setAdding] = useState(false);

  const all = data.appointments.filter((a) => (!type || a.type === type) && (!owner || a.agentId === owner));
  const key = (a: Appointment) => a.date + a.time;
  const list = day
    ? all.filter((a) => a.date === day).sort((a, b) => key(a).localeCompare(key(b)))
    : tab === "Upcoming"
      ? all.filter((a) => a.date >= TODAY && a.status === "Scheduled").sort((a, b) => key(a).localeCompare(key(b)))
      : all.filter((a) => a.date < TODAY || a.status !== "Scheduled").sort((a, b) => key(b).localeCompare(key(a)));

  const offset = (month.getDay() + 6) % 7;
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: Math.ceil((offset + days) / 7) * 7 }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i - offset + 1));
  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
  const set = (a: Appointment, status: Appointment["status"]) => { update("appointments", a.id, { status }, `${a.title} ${status.toLowerCase()}`); toast(`Marked ${status.toLowerCase()}`); };

  return (
    <>
      <PageHeader title="Appointments" subtitle="Viewings, calls, meetings and customer follow-ups">
        <Button variant="primary" onClick={() => setAdding(true)}><Plus size={16} />Schedule</Button>
      </PageHeader>
      <div className="card toolbar">
        <Select label="Type" value={type} onChange={setType} options={APPOINTMENT_TYPES} all="All types" />
        <Select label="Agent" value={owner} onChange={setOwner} options={data.agents.map((a) => [a.id, a.name] as [string, string])} all="All agents" />
      </div>
      <div className="grid wide-left">
        <Card title={month.toLocaleDateString("en-GB", { month: "long", year: "numeric" })} action={
          <div className="row">
            <button type="button" className="icon-btn" onClick={() => shift(-1)} aria-label="Previous month"><ChevronLeft size={18} /></button>
            <Button size="sm" onClick={() => { setMonth(new Date(now.getFullYear(), now.getMonth(), 1)); setDay(TODAY); }}>Today</Button>
            <button type="button" className="icon-btn" onClick={() => shift(1)} aria-label="Next month"><ChevronRight size={18} /></button>
          </div>}>
          <div className="calendar">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <b key={d}>{d}</b>)}
            {cells.map((c) => {
              const iso = isoDate(c);
              const events = all.filter((a) => a.date === iso && a.status !== "Cancelled").sort((a, b) => a.time.localeCompare(b.time));
              return (
                <button type="button" key={iso} onClick={() => setDay(day === iso ? null : iso)} aria-pressed={day === iso}
                  aria-label={`${fmtDate(iso)}, ${events.length} appointments`}
                  className={`${c.getMonth() !== month.getMonth() ? "dim" : ""} ${iso === TODAY ? "today-cell" : ""} ${day === iso ? "sel" : ""}`}>
                  <span>{c.getDate()}</span>
                  {events.slice(0, 2).map((e) => <small key={e.id} className={`ev ev-${e.type}`}>{e.time} {e.type}</small>)}
                  {events.length > 2 && <small>+{events.length - 2} more</small>}
                </button>
              );
            })}
          </div>
        </Card>
        <Card title={day ? fmtDate(day, { weekday: "long", day: "numeric", month: "long" }) : "Agenda"}
          action={day ? <Button size="sm" onClick={() => setDay(null)}>Show all</Button> : <Segmented value={tab} onChange={setTab} options={["Upcoming", "Past"]} />}>
          {list.length === 0 ? <EmptyState title="Nothing booked" hint="Schedule a viewing or follow-up." action={<Button onClick={() => setAdding(true)}>Schedule</Button>} /> : (
            <ul className="appts">
              {list.map((a) => (
                <li key={a.id} className={`ev-${a.type}`}>
                  <div className="row between"><Badge label={a.type} />{a.status !== "Scheduled" && <Badge label={a.status} />}</div>
                  <strong>{a.title}</strong>
                  <p><Clock size={13} />{fmtDate(a.date, { weekday: "short", day: "numeric", month: "short" })}, {a.time} · {a.duration} min</p>
                  {property(a.propertyId) && <p><MapPin size={13} />{property(a.propertyId)!.location}</p>}
                  <p>{a.client} with {agent(a.agentId)?.name}</p>
                  {a.notes && <p>{a.notes}</p>}
                  {a.status === "Scheduled" && (
                    <div className="row">
                      <Button size="sm" onClick={() => set(a, "Completed")}><Check size={13} />Complete</Button>
                      <Button size="sm" variant="ghost" onClick={() => set(a, "Cancelled")}><X size={13} />Cancel</Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      {adding && <CreateForm kind="appointment" preset={day ? { date: day } : {}} onClose={() => setAdding(false)} />}
    </>
  );
}
