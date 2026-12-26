import { FormEvent, ReactNode, useState } from "react";
import { Modal, Button } from "./ui";
import { useStore } from "../store/store";
import { addDays, newId, TODAY } from "../lib/format";
import { APPOINTMENT_TYPES, CONTACT_TYPES, DEAL_STAGES, LEAD_SOURCES, PRIORITIES, PROPERTY_STATUSES, PROPERTY_TYPES } from "../types";

type Opt = string | [string, string];
export interface FieldDef {
  name: string; label: string; type?: "text" | "email" | "tel" | "number" | "date" | "time" | "textarea" | "select" | "file";
  options?: readonly Opt[]; value?: string; required?: boolean; wide?: boolean; placeholder?: string;
}
export type Values = Record<string, string>;

/** One schema-driven form used by every "Add" flow, so validation and layout stay consistent. */
export function FormModal({ title, subtitle, fields, submit, onClose, onSubmit }: { title: string; subtitle?: string; fields: FieldDef[]; submit: string; onClose: () => void; onSubmit: (v: Values) => void }) {
  const [v, setV] = useState<Values>(() => Object.fromEntries(fields.map((f) => {
    const o = f.options?.[0];
    return [f.name, f.value ?? (o ? (Array.isArray(o) ? o[0] : o) : "")];
  })));
  const [errors, setErrors] = useState<Values>({});
  const set = (k: string, x: string) => setV((p) => ({ ...p, [k]: x }));

  const save = (e: FormEvent) => {
    e.preventDefault();
    const errs: Values = {};
    fields.forEach((f) => {
      const x = v[f.name].trim();
      if (f.required && !x) errs[f.name] = `Enter ${f.label.toLowerCase().replace(/ \(.*\)/, "")}.`;
      else if (x && f.type === "email" && !/^\S+@\S+\.\S+$/.test(x)) errs[f.name] = "Enter a valid email, like name@example.com.";
      else if (x && f.type === "number" && !(Number(x) >= 0)) errs[f.name] = "Enter a number of 0 or more.";
    });
    setErrors(errs);
    if (!Object.keys(errs).length) { onSubmit(v); onClose(); }
  };

  const control = (f: FieldDef): ReactNode => {
    const common = { id: `f-${f.name}`, "aria-invalid": !!errors[f.name] };
    if (f.type === "select") return (
      <select {...common} value={v[f.name]} onChange={(e) => set(f.name, e.target.value)}>
        {f.options!.map((o) => { const [val, l] = Array.isArray(o) ? o : [o, o]; return <option key={val} value={val}>{l}</option>; })}
      </select>
    );
    if (f.type === "textarea") return <textarea {...common} rows={3} value={v[f.name]} onChange={(e) => set(f.name, e.target.value)} placeholder={f.placeholder} />;
    if (f.type === "file") return (
      <input {...common} type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => {
        const file = e.target.files?.[0];
        if (!file) return set(f.name, "");
        const r = new FileReader();
        r.onload = () => set(f.name, String(r.result));
        r.readAsDataURL(file);
      }} />
    );
    return <input {...common} type={f.type ?? "text"} value={v[f.name]} onChange={(e) => set(f.name, e.target.value)} placeholder={f.placeholder} />;
  };

  return (
    <Modal title={title} subtitle={subtitle} onClose={onClose}>
      <form onSubmit={save} noValidate className="form">
        {fields.map((f) => (
          <div key={f.name} className={`field ${f.wide ? "wide" : ""}`}>
            <label htmlFor={`f-${f.name}`}>{f.label}{f.required && <b aria-hidden> *</b>}</label>
            {control(f)}
            {errors[f.name] && <small role="alert">{errors[f.name]}</small>}
          </div>
        ))}
        <div className="form-actions wide"><Button onClick={onClose}>Cancel</Button><button className="btn btn-primary" type="submit">{submit}</button></div>
      </form>
    </Modal>
  );
}

export type FormKind = "lead" | "contact" | "property" | "deal" | "appointment" | "task" | "agent";

export function CreateForm({ kind, onClose, preset = {} }: { kind: FormKind; onClose: () => void; preset?: Values }) {
  const { data, add, toast, me, live, isAdmin, convertLead, invite } = useStore();
  // Agents can only file records under themselves; administrators choose anyone.
  const agentOpts: Opt[] = data.agents.filter((a) => isAdmin || a.id === me.id).map((a) => [a.id, a.name]);
  const propOpts: Opt[] = data.properties.map((p) => [p.id, p.title]);
  const own = (preferred?: string) => (isAdmin ? preferred : me.id);
  const agent: FieldDef = { name: "agentId", label: "Assigned agent", type: "select", options: agentOpts, value: own() };
  // A client is an existing contact or an open lead, never free text.
  const clientOpts: Opt[] = [
    ["", "Choose a client"],
    ...data.contacts.map((c): Opt => [`c:${c.id}`, c.name]),
    ...data.leads.filter((l) => !l.contactId && l.status !== "Lost" && l.status !== "Converted").map((l): Opt => [`l:${l.id}`, `${l.name} (lead)`]),
  ];
  const presetClient = preset.leadId ? `l:${preset.leadId}` : preset.contactId ? `c:${preset.contactId}` : "";
  const client: FieldDef = { name: "client", label: "Client", type: "select", options: clientOpts, value: presetClient, required: true };
  const nameOf = (v: string) => (v.startsWith("c:") ? data.contacts.find((c) => c.id === v.slice(2))?.name : data.leads.find((l) => l.id === v.slice(2))?.name) ?? "";
  const who: FieldDef[] = [
    { name: "name", label: "Full name", required: true, placeholder: "e.g. Amaka Nwosu" },
    { name: "phone", label: "Phone number", type: "tel", required: true, placeholder: "+234 803 000 0000" },
    { name: "email", label: "Email address", type: "email", required: true },
  ];
  const done = (msg: string) => toast(msg);

  const config: Record<FormKind, { title: string; subtitle?: string; submit: string; fields: FieldDef[]; save: (v: Values) => void }> = {
    lead: {
      title: "Add lead", subtitle: "Capture a new enquiry and assign it to an agent.", submit: "Add lead",
      fields: [...who,
        { name: "source", label: "Lead source", type: "select", options: LEAD_SOURCES }, agent,
        { name: "interest", label: "Interested in", type: "select", options: PROPERTY_TYPES },
        { name: "budget", label: "Budget (₦)", type: "number" }, { name: "location", label: "Preferred area" },
        { name: "note", label: "First note", type: "textarea", wide: true }],
      save: (v) => {
        add("leads", { id: newId(), name: v.name, phone: v.phone, email: v.email, source: v.source as never, agentId: v.agentId, interest: v.interest as never, budget: Number(v.budget) || 0, location: v.location || "Lagos", status: "New", createdAt: TODAY, notes: [{ date: TODAY, text: v.note || "Lead added manually." }] }, `New ${v.source} lead: ${v.name}`);
        done("Lead added");
      },
    },
    contact: {
      title: "Add contact", submit: "Add contact",
      fields: [...who, { name: "company", label: "Company" }, { name: "type", label: "Contact type", type: "select", options: CONTACT_TYPES }, agent],
      save: (v) => { add("contacts", { id: newId(), name: v.name, phone: v.phone, email: v.email, company: v.company || undefined, type: v.type as never, agentId: v.agentId, status: "Active", since: TODAY }, `New contact: ${v.name}`); done("Contact added"); },
    },
    property: {
      title: "Add property", subtitle: "Create a listing. A photo is optional.", submit: "Add property",
      fields: [
        { name: "title", label: "Property title", required: true, wide: true },
        { name: "location", label: "Location", required: true, placeholder: "Ikoyi, Lagos" },
        { name: "price", label: "Price (₦)", type: "number", required: true },
        { name: "type", label: "Property type", type: "select", options: PROPERTY_TYPES },
        { name: "listing", label: "Listing", type: "select", options: ["Sale", "Rent"] },
        { name: "status", label: "Availability", type: "select", options: PROPERTY_STATUSES }, agent,
        { name: "beds", label: "Bedrooms", type: "number", value: "3" }, { name: "baths", label: "Bathrooms", type: "number", value: "3" },
        { name: "area", label: "Size (m²)", type: "number", value: "200" },
        { name: "image", label: "Photo", type: "file" },
        { name: "description", label: "Description", type: "textarea", wide: true }],
      save: (v) => { add("properties", { id: newId(), title: v.title, location: v.location, price: Number(v.price), type: v.type as never, listing: v.listing as never, status: v.status as never, agentId: v.agentId, beds: Number(v.beds), baths: Number(v.baths), area: Number(v.area), image: v.image || undefined, description: v.description || "No description yet.", views: 0, enquiries: 0, listedAt: TODAY }, `${v.title} listed`); done("Property added"); },
    },
    deal: {
      title: "New opportunity", submit: "Create deal",
      fields: [
        client,
        { name: "propertyId", label: "Property", type: "select", options: [["", data.properties.length ? "Choose a property" : "Add a property first"], ...propOpts], value: preset.propertyId, required: true },
        { name: "value", label: "Deal value (₦)", type: "number", placeholder: "Defaults to listing price" },
        { name: "stage", label: "Stage", type: "select", options: DEAL_STAGES, value: preset.stage },
        { ...agent, value: own(preset.agentId) },
        { name: "expectedClose", label: "Expected close", type: "date", value: addDays(TODAY, 30), required: true }],
      save: (v) => {
        const p = data.properties.find((x) => x.id === v.propertyId)!;
        const name = nameOf(v.client);
        const contactId = v.client.startsWith("l:") ? convertLead(v.client.slice(2)) : v.client.slice(2);
        add("deals", { id: newId(), title: p.title, client: name, contactId, propertyId: p.id, agentId: v.agentId, value: Number(v.value) || p.price, stage: v.stage as never, createdAt: TODAY, expectedClose: v.expectedClose, closedAt: v.stage.startsWith("Closed") ? TODAY : undefined }, `New deal: ${name}, ${p.title}`);
        done("Deal created");
      },
    },
    appointment: {
      title: "Schedule appointment", submit: "Schedule",
      fields: [
        { name: "title", label: "Title", required: true, wide: true, value: preset.title, placeholder: "e.g. Viewing: The Orchid Terrace" },
        { name: "type", label: "Type", type: "select", options: APPOINTMENT_TYPES, value: preset.type },
        client,
        { name: "date", label: "Date", type: "date", required: true, value: preset.date ?? TODAY },
        { name: "time", label: "Time", type: "time", required: true, value: "10:00" },
        { name: "propertyId", label: "Property", type: "select", options: [["", "No property"], ...propOpts], value: preset.propertyId },
        { ...agent, value: own(preset.agentId) },
        { name: "notes", label: "Notes", type: "textarea", wide: true }],
      save: (v) => {
        const clash = data.appointments.find((a) => a.status === "Scheduled" && a.agentId === v.agentId && a.date === v.date && a.time === v.time);
        add("appointments", { id: newId(), title: v.title, type: v.type as never, client: nameOf(v.client), contactId: v.client.startsWith("c:") ? v.client.slice(2) : undefined, leadId: v.client.startsWith("l:") ? v.client.slice(2) : undefined, date: v.date, time: v.time, duration: 60, agentId: v.agentId, propertyId: v.propertyId || undefined, notes: v.notes, status: "Scheduled" }, `Scheduled: ${v.title}`);
        done(clash ? `Scheduled. Note: overlaps "${clash.title}"` : "Appointment scheduled");
      },
    },
    task: {
      title: "Add task", submit: "Add task",
      fields: [
        { name: "title", label: "Task", required: true, wide: true },
        { name: "due", label: "Due date", type: "date", required: true, value: TODAY },
        { name: "priority", label: "Priority", type: "select", options: PRIORITIES, value: "Medium" },
        agent, { name: "propertyId", label: "Related property", type: "select", options: [["", "None"], ...propOpts] }],
      save: (v) => { add("tasks", { id: newId(), title: v.title, due: v.due, priority: v.priority as never, agentId: v.agentId, propertyId: v.propertyId || undefined, related: data.properties.find((p) => p.id === v.propertyId)?.title, done: false }, `Task added: ${v.title}`); done("Task added"); },
    },
    agent: {
      title: live ? "Invite agent" : "Add agent", subtitle: live ? "They get an email with a link to set their password." : undefined, submit: live ? "Send invitation" : "Add agent",
      fields: [...who, { name: "role", label: "Role", value: "Sales Agent", required: true }, { name: "area", label: "Coverage area" }, { name: "target", label: "Annual sales target (₦)", type: "number", value: "500000000" }],
      save: (v) => invite({ id: newId(), name: v.name, phone: v.phone, email: v.email, role: v.role, area: v.area || "Lagos", target: Number(v.target) || 0, joined: TODAY }),
    },
  };

  const c = config[kind];
  return <FormModal title={c.title} subtitle={c.subtitle} submit={c.submit} fields={c.fields} onClose={onClose} onSubmit={c.save} />;
}
