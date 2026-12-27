// Dashboard calculations. Every figure shown on the overview comes from here, so sections agree.
import { Data, Deal, ID, Lead, Property } from "../types";
import { addDays, daysBetween, fmtShort, isoDate, parseDate, pct, TODAY } from "./format";

export const RANGES = [["30d", "Last 30 days"], ["90d", "Last 90 days"], ["6m", "Last 6 months"], ["12m", "Last 12 months"]] as const;
export type RangeKey = (typeof RANGES)[number][0];

export interface Span { start: string; end: string }
export interface Bucket extends Span { label: string }
export interface Period extends Span { prev: Span; buckets: Bucket[]; unit: "Weekly" | "Fortnightly" | "Monthly"; label: string }

const monthStart = (offset: number) => { const d = parseDate(TODAY); return isoDate(new Date(d.getFullYear(), d.getMonth() + offset, 1)); };
const monthsBack = (n: number) => {
  const d = parseDate(TODAY);
  const last = new Date(d.getFullYear(), d.getMonth() - n + 1, 0).getDate();
  return isoDate(new Date(d.getFullYear(), d.getMonth() - n, Math.min(d.getDate(), last)));
};

export function period(key: RangeKey): Period {
  const label = RANGES.find((r) => r[0] === key)![1].toLowerCase();
  if (key === "30d" || key === "90d") {
    const [days, size] = key === "30d" ? [30, 6] : [90, 15];
    const start = addDays(TODAY, -(days - 1));
    const buckets = Array.from({ length: days / size }, (_, i) => {
      const s = addDays(start, i * size);
      return { start: s, end: addDays(s, size - 1), label: fmtShort(s) };
    });
    return { start, end: TODAY, prev: { start: addDays(start, -days), end: addDays(start, -1) }, buckets, unit: key === "30d" ? "Weekly" : "Fortnightly", label };
  }
  const n = key === "6m" ? 6 : 12;
  const buckets = Array.from({ length: n }, (_, i) => {
    const s = monthStart(i - n + 1);
    return { start: s, end: i === n - 1 ? TODAY : addDays(monthStart(i - n + 2), -1), label: parseDate(s).toLocaleDateString("en-GB", { month: "short" }) };
  });
  // The previous period stops at the same day of the month, so a part-month is compared fairly.
  return { start: buckets[0].start, end: TODAY, prev: { start: monthStart(-2 * n + 1), end: monthsBack(n) }, buckets, unit: "Monthly", label };
}

export const within = (date: string | undefined, s: Span) => !!date && date >= s.start && date <= s.end;

export const leadsIn = (leads: Lead[], s: Span) => leads.filter((l) => within(l.createdAt, s));
export const wonIn = (deals: Deal[], s: Span) => deals.filter((d) => d.stage === "Closed Won" && within(d.closedAt, s));
export const total = (deals: Deal[]) => deals.reduce((a, d) => a + d.value, 0);
export const rate = (leads: Lead[]) => pct(leads.filter((l) => l.status === "Converted").length, leads.length);

/** Percentage change, or null when there is nothing earlier to compare with. */
export const change = (now: number, before: number) => (before ? ((now - before) / before) * 100 : null);

export const isOpen = (d: Deal) => !d.stage.startsWith("Closed");

/** The most recent thing that happened on a deal: a stage change or a meeting with that client. */
export function lastActivity(data: Data, d: Deal) {
  let best = { date: d.stageChangedAt ?? d.createdAt, text: d.stageChangedAt && d.stageChangedAt !== d.createdAt ? `Moved to ${d.stage}` : "Deal opened" };
  for (const a of data.appointments) {
    if (a.status !== "Cancelled" && a.date <= TODAY && a.date >= best.date && d.contactId && a.contactId === d.contactId)
      best = { date: a.date, text: a.status === "Completed" ? `${a.type} completed` : `${a.type} booked today` };
  }
  return best;
}

export const STALE_DAYS = 14;
export function attention(data: Data) {
  return data.deals.filter(isOpen).flatMap((d) => {
    const idle = daysBetween(lastActivity(data, d).date, TODAY);
    const left = daysBetween(TODAY, d.expectedClose);
    const issue = left < 0 ? { reason: `Close date passed ${-left} day${left === -1 ? "" : "s"} ago`, rank: 0, tone: "red" }
      : idle >= STALE_DAYS ? { reason: `No activity for ${idle} days`, rank: 1, tone: "amber" }
      : left <= 7 && d.stage === "Negotiation" ? { reason: left === 0 ? "Due to close today" : `Due to close in ${left} day${left === 1 ? "" : "s"}`, rank: 2, tone: "blue" }
      : null;
    return issue ? [{ deal: d, ...issue }] : [];
  }).sort((a, b) => a.rank - b.rank || b.deal.value - a.deal.value);
}

/** The listing a lead is about, inferred from their deals or viewings when not recorded directly. */
export function interestedProperty(data: Data, l: Lead): Property | undefined {
  const id: ID | undefined = l.propertyId
    ?? (l.contactId ? data.deals.find((d) => d.contactId === l.contactId)?.propertyId : undefined)
    ?? data.appointments.find((a) => a.propertyId && (a.leadId === l.id || (l.contactId && a.contactId === l.contactId)))?.propertyId;
  return data.properties.find((p) => p.id === id);
}

export function interactions(data: Data) {
  const notes = data.leads.flatMap((l) => l.notes.filter((n) => !n.system && n.text !== "Enquiry received and logged." && n.text !== "Lead added manually.")
    .map((n) => ({ date: n.date, who: l.name, text: n.text, kind: "Note", link: `leads-${l.id}`, agentId: l.agentId })));
  const met = data.appointments.filter((a) => a.status === "Completed")
    .map((a) => ({ date: a.date, who: a.client, text: a.title.replace(`${a.type}: `, ""), kind: a.type as string, link: a.contactId ? `contacts-${a.contactId}` : `leads-${a.leadId}`, agentId: a.agentId }));
  return [...met, ...notes].sort((a, b) => b.date.localeCompare(a.date));
}

const SYSTEM_NOTES = ["Enquiry received and logged.", "Lead added manually."];
const appointmentsFor = (data: Data, l: Lead) => data.appointments.filter((a) => a.leadId === l.id || (!!l.contactId && a.contactId === l.contactId));

/** When someone last spoke to or met this lead. */
export function lastContact(data: Data, l: Lead): string | undefined {
  return [
    ...l.notes.filter((n) => !n.system && !SYSTEM_NOTES.includes(n.text)).map((n) => n.date),
    ...appointmentsFor(data, l).filter((a) => a.status === "Completed").map((a) => a.date),
  ].sort().pop();
}

/** The stored status, or "Viewing Scheduled" while an open lead has a viewing booked. */
export function leadStage(data: Data, l: Lead): string {
  if (l.status === "Converted" || l.status === "Lost") return l.status;
  return appointmentsFor(data, l).some((a) => a.type === "Viewing" && a.status === "Scheduled" && a.date >= TODAY) ? "Viewing Scheduled" : l.status;
}
export const LEAD_STAGES = ["New", "Contacted", "Qualified", "Viewing Scheduled", "Nurturing", "Converted", "Lost"];
