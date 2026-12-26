import { Agent, Appointment, Contact, Data, Deal, Lead, LEAD_SOURCES, LeadStatus, Property, Task } from "../types";
import { addDays, daysBetween, isoDate, parseDate, TODAY } from "../lib/format";

// Deterministic generator so the demo looks identical on every load.
let s = 42;
const rnd = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
const pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)];
const weighted = <T,>(items: readonly T[], w: number[]) => {
  let r = rnd() * w.reduce((x, y) => x + y, 0);
  for (let i = 0; i < items.length; i++) if ((r -= w[i]) <= 0) return items[i];
  return items[items.length - 1];
};
const ago = (n: number) => addDays(TODAY, -n);
const ahead = (n: number) => addDays(TODAY, n);
const phone = () => `+234 ${pick(["803", "805", "813", "816", "703", "901"])} ${int(100, 999)} ${int(1000, 9999)}`;
// Reserved example domains, so a synthetic address can never reach a real person.
const mail = (name: string, domain = pick(["example.com", "example.net", "example.org"])) =>
  `${name.toLowerCase().replace(/[^a-z ]/g, "").trim().replace(/ +/g, ".")}@${domain}`;

const agents: Agent[] = ([
  ["Adaeze Okonkwo", "Senior Sales Agent", "Ikoyi & Banana Island", 2200],
  ["Tunde Bakare", "Sales Agent", "Lekki Phase 1", 1200],
  ["Ngozi Eze", "Senior Sales Agent", "Victoria Island", 2000],
  ["Ibrahim Musa", "Sales Agent", "Ikeja GRA & Maryland", 1400],
  ["Funke Adeyemi", "Lettings Specialist", "Eko Atlantic", 1300],
  ["Emeka Obi", "Associate Agent", "Ajah & Sangotedo", 1500],
] as const).map(([name, role, area, target], i) => ({
  id: `AG${i + 1}`, name, role, area, target: target * 1e6, email: mail(name, "harbourstone.example"), phone: phone(), joined: ago(int(200, 1400)),
}));

type P = [string, string, number, Property["type"], Property["status"], number, number, number, Property["listing"]?];
const rawProps: P[] = [
  ["Lagoon View Penthouse", "Ikoyi, Lagos", 950, "Penthouse", "Available", 4, 5, 420],
  ["The Orchid Terrace", "Lekki Phase 1, Lagos", 185, "Terrace", "Available", 4, 4, 260],
  ["Marina Heights Apartment", "Victoria Island, Lagos", 14, "Apartment", "Let", 3, 3, 180, "Rent"],
  ["Palm Court Duplex", "Ikeja GRA, Lagos", 320, "Detached Duplex", "Reserved", 5, 6, 480],
  ["Azure Waterfront Residence", "Banana Island, Lagos", 1450, "Detached Duplex", "Available", 6, 7, 750],
  ["Cedar Grove Apartment", "Yaba, Lagos", 72, "Apartment", "Available", 2, 2, 110],
  ["Atlantic Business Suites", "Eko Atlantic, Lagos", 680, "Commercial", "Available", 0, 4, 520],
  ["Sangotedo Garden Plot", "Sangotedo, Lagos", 45, "Land", "Available", 0, 0, 600],
  ["Admiralty Way Offices", "Lekki Phase 1, Lagos", 38, "Commercial", "Available", 0, 3, 300, "Rent"],
  ["Bourdillon Sky Flat", "Ikoyi, Lagos", 540, "Apartment", "Sold", 3, 4, 240],
  ["Coral Springs Terrace", "Ajah, Lagos", 95, "Terrace", "Available", 4, 4, 210],
  ["Maryland Crest Duplex", "Maryland, Lagos", 210, "Detached Duplex", "Available", 4, 5, 350],
  ["Eko Pearl Penthouse", "Eko Atlantic, Lagos", 1100, "Penthouse", "Reserved", 4, 5, 390],
  ["Chevron Drive Townhome", "Lekki, Lagos", 160, "Terrace", "Sold", 4, 4, 230],
  ["Oniru Studio Lofts", "Oniru, Lagos", 6.5, "Apartment", "Available", 1, 1, 58, "Rent"],
  ["Ibeju Coastal Acres", "Ibeju-Lekki, Lagos", 28, "Land", "Available", 0, 0, 650],
  ["Admiralty Crest Residences", "Lekki Phase 1, Lagos", 260, "Apartment", "Available", 3, 4, 190],
  ["Abraham Adesanya Family Home", "Ajah, Lagos", 145, "Detached Duplex", "Available", 4, 5, 310],
  ["Adeola Odeku Corporate House", "Victoria Island, Lagos", 920, "Commercial", "Available", 0, 6, 860],
  ["Allen Avenue Apartments", "Ikeja, Lagos", 88, "Apartment", "Available", 3, 3, 140],
];

// Representative photographs under the Unsplash License, loaded from Unsplash's image host.
// They illustrate the demo listings and are not pictures of real properties in Lagos.
const photos: [string, string][] = [
  ["1624204386084-dd8c05e32226", "Tobias Wilden"], ["1625283518755-6047df2fb180", "Simi Iluyomade"], ["1545324418-cc1a3fa10c00", "Marlene Céline Nordvik"], ["1580587771525-78b9dba3b914", "Ярослав Алексеенко"],
  ["1613977257363-707ba9348227", "John Fornander"], ["1775733924031-521cd86c69cc", "Aalo Lens"], ["1574958269340-fa927503f3dd", "kaleb tapp"], ["1586803555480-d98e84e39cf2", "Ali Köse"],
  ["1764675908749-0bba93394698", "Wolfgang Weiser"], ["1515263487990-61b07816b324", "Luke van Zyl"], ["1576375801517-45814f908aa4", "the Bialons"], ["1600596542815-ffad4c1539a9", "Frames For Your Heart"],
  ["1761509386107-9baefe0073f2", "bahareh moradian"], ["1628744448840-55bdb2497bd4", "Zac Gudakov"], ["1460317442991-0ec209397118", "Brandon Griggs"], ["1599809563132-4b678fb6f611", "Valentin Salja"],
  ["1784853879843-f3c5aacf2569", "SM Rodriguez"], ["1706808849777-96e0d7be3bb7", "Salman Saqib"], ["1600531529272-023c4b821f14", "Aron Yigin"], ["1762172453959-38ab954a7aa4", "Vitali Holstinin"],
];
const owner = [0, 1, 2, 3, 0, 5, 4, 5, 1, 0, 5, 3, 4, 1, 2, 5, 1, 5, 2, 3];
const properties: Property[] = rawProps.map(([title, location, price, type, status, beds, baths, area, listing = "Sale"], i) => ({
  id: `PR${101 + i}`, title, location, price: price * 1e6, type, status, listing, beds, baths, area, agentId: agents[owner[i]].id,
  views: 0, enquiries: 0,
  // Older listings anchor the history; the rest arrived over the past year.
  listedAt: ago([1, 7, 11].includes(i) ? int(790, 880) : [0, 3, 6, 8, 9, 13].includes(i) ? int(380, 690) : int(20, 330)),
  image: `https://images.unsplash.com/photo-${photos[i][0]}?auto=format&fit=crop&w=900&q=70`, credit: photos[i][1],
  description: `${type === "Land" ? "Dry, fenced plot with registered survey" : type === "Commercial" ? "Flexible commercial space with backup power and dedicated parking" : "Well-finished home with fitted kitchen, 24-hour power and estate security"} in ${location.split(",")[0]}.`,
}));

const first = ["Damilola", "Ebuka", "Hauwa", "Jide", "Lola", "Musa", "Nnamdi", "Osas", "Patience", "Rasheed", "Chidi", "Amaka", "Segun", "Halima", "Kunle", "Ifeoma", "Yusuf", "Bisi", "Obinna", "Zainab", "Femi", "Chiamaka", "Danjuma", "Ronke", "Uche", "Aisha", "Tobi", "Nkechi", "Kelechi", "Sade"];
const last = ["Akande", "Chukwu", "Dike", "Essien", "Garba", "Igwe", "Johnson", "Kalu", "Oyelaran", "Sanni", "Adebayo", "Nwosu", "Bello", "Okafor", "Ogunleye", "Lawal", "Umeh", "Balogun", "Ekpo", "Abdullahi", "Ojo", "Anyanwu", "Fashola", "Idris"];
const names = new Set<string>();
const person = () => {
  let n: string;
  do n = `${pick(first)} ${pick(last)}`; while (names.has(n));
  names.add(n);
  return n;
};

// 24 months of history, so every period can be compared with the one before it.
const now = parseDate(TODAY);
const span = daysBetween(isoDate(new Date(now.getFullYear(), now.getMonth() - 23, 1)), TODAY);

const noteText = ["Called: wants a flexible payment plan.", "Sent brochure and floor plan on WhatsApp.", "Prefers weekend viewings.", "Asked about title documents and service charge.", "Comparing two options, follow up next week."];
const day = (d: string) => (d > TODAY ? TODAY : d);
const leads: Lead[] = [];
const addLead = (name: string, property: Property, agentId: string, createdAt: string, status: LeadStatus) => {
  const notes = [{ date: createdAt, text: "Enquiry received and logged." }];
  if (status !== "New") notes.unshift({ date: day(addDays(createdAt, int(0, 9))), text: pick(noteText) });
  const lead: Lead = {
    id: "", name, email: mail(name), phone: phone(), status, createdAt,
    source: weighted(LEAD_SOURCES, [24, 19, 18, 21, 7, 11]), agentId, propertyId: property.id,
    budget: Math.round((property.price * (0.95 + rnd() * 0.2)) / 5e5) * 5e5, interest: property.type, location: property.location.split(",")[0],
    notes,
  };
  leads.push(lead);
  return lead;
};

// Every deal starts as a lead: same person, property and agent.
const deals: Deal[] = [];
const origin = new Map<Deal, Lead>();
const addDeal = (p: Property, agentId: string, value: number, stage: Deal["stage"], createdAt: string, leadDate: string, expectedClose: string, stageChangedAt: string, closedAt?: string) => {
  const name = person();
  const deal: Deal = { id: `DL${201 + deals.length}`, title: p.title, client: name, propertyId: p.id, agentId, value, stage, createdAt, expectedClose, closedAt, stageChangedAt };
  origin.set(deal, addLead(name, p, agentId, leadDate, stage === "Closed Lost" ? "Lost" : "Converted"));
  deals.push(deal);
};
const byId = (id: string) => properties.find((x) => x.id === id)!;
const nearAsking = (p: Property) => Math.round((p.price * (0.94 + rnd() * 0.06)) / 5e5) * 5e5;

// Completed sales over 24 months: units in developments, sold one by one close to asking price.
const units = properties.filter((p) => p.listing === "Sale" && p.price <= 350e6 && p.status === "Available");
units.forEach((p) => (p.description += " Units in this development are sold individually."));
for (let i = 0; i < 24; i++) {
  const m = now.getMonth() - 23 + i;
  const lastDay = i === 23 ? now.getDate() : new Date(now.getFullYear(), m + 1, 0).getDate();
  const count = int(3, 4) + Math.floor(i / 8);
  for (let k = 0; k < count; k++) {
    const closedAt = isoDate(new Date(now.getFullYear(), m, int(1, lastDay)));
    const createdAt = addDays(closedAt, -int(20, 60));
    const leadDate = addDays(createdAt, -int(2, 21));
    const listed = units.filter((p) => p.listedAt <= leadDate);
    const p = listed.length ? pick(listed) : byId("PR102");
    const won = k < 2 || rnd() > 0.3;
    addDeal(p, agents[deals.length % agents.length].id, nearAsking(p), won ? "Closed Won" : "Closed Lost", createdAt, leadDate, closedAt, closedAt, closedAt);
  }
}
// The two listings marked Sold each have the sale that closed them.
([["PR110", 38], ["PR114", 16]] as const).forEach(([pid, days]) => {
  const p = byId(pid);
  addDeal(p, p.agentId, nearAsking(p), "Closed Won", ago(days + 35), ago(days + 50), ago(days), ago(days), ago(days));
});
// Open pipeline: [property, days since last stage change, days until expected close].
const open: [Deal["stage"], [string, number, number][]][] = [
  ["New Opportunity", [["PR106", 2, 61], ["PR111", 0, 48], ["PR108", 19, 33], ["PR120", 5, 72]]],
  ["Qualified", [["PR102", 4, 40], ["PR112", 23, 26], ["PR117", 8, 55]]],
  ["Viewing Scheduled", [["PR101", 1, 44], ["PR105", 3, 38], ["PR118", 16, 29], ["PR119", 2, 50]]],
  ["Negotiation", [["PR104", 2, 5], ["PR113", 6, -4], ["PR107", 1, 18]]],
];
open.forEach(([stage, list]) =>
  list.forEach(([pid, idle, due]) => {
    const p = byId(pid);
    const created = idle + int(6, 30);
    addDeal(p, p.agentId, p.price, stage, ago(created), ago(created + int(1, 12)), ahead(due), ago(idle));
  }),
);

// Enquiries that have not become deals, weighted towards recent months.
for (let i = 0, rest = 430 - leads.length; i < rest; i++) {
  const age = i < 6 ? int(0, 5) : Math.floor(span * Math.pow(rnd(), 1.15));
  const statuses: LeadStatus[] = ["New", "Contacted", "Qualified", "Nurturing", "Lost"];
  const status = age < 7 ? weighted(statuses, [6, 3, 1, 0, 0]) : age < 45 ? weighted(statuses, [1, 4, 4, 2, 1]) : weighted(statuses, [0, 1, 2, 3, 5]);
  const createdAt = ago(age);
  const p = pick(properties.filter((x) => x.listedAt <= createdAt && !(age < 60 && x.status === "Sold")));
  addLead(person(), p, p.agentId, createdAt, status);
}
leads.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).forEach((l, i) => (l.id = `LD${1001 + i}`));
properties.forEach((p) => {
  p.enquiries = leads.filter((l) => l.propertyId === p.id).length;
  p.views = p.enquiries * int(18, 34) + int(20, 140);
});

// Targets are set from each agent's trailing-year sales, giving a realistic spread of attainment.
const yearAgo = ago(365);
agents.forEach((a, i) => {
  const sold = deals.filter((d) => d.agentId === a.id && d.stage === "Closed Won" && d.closedAt! > yearAgo).reduce((s, d) => s + d.value, 0);
  a.target = Math.round(sold / [0.92, 1.08, 0.81, 1.14, 0.73, 0.97][i] / 5e7) * 5e7;
});

const contacts: Contact[] = [];
const addContact = (name: string, agentId: string, status: Contact["status"], since = ago(int(10, 700))) =>
  contacts.push({
    id: `CT${301 + contacts.length}`, name, email: mail(name), phone: phone(), agentId, status,
    type: weighted(["Buyer", "Seller", "Landlord", "Tenant", "Investor"] as const, [45, 15, 12, 13, 15]),
    company: rnd() > 0.75 ? pick(["Sterling Ridge Ltd", "Harbourline Capital", "Kora Logistics", "Zenfield Foods", "Bluecrest Partners"]) : undefined,
    since,
  });
// Each deal client is a contact, linked back to the lead they came from.
// Clients are active while a deal is open or was won in the last six months.
deals.forEach((d) => {
  const lead = origin.get(d)!;
  addContact(d.client, d.agentId, !d.stage.startsWith("Closed") || (d.stage === "Closed Won" && d.closedAt! > ago(182)) ? "Active" : "Inactive", d.createdAt);
  const c = contacts[contacts.length - 1];
  Object.assign(c, { email: lead.email, phone: lead.phone, type: "Buyer" });
  d.contactId = lead.contactId = c.id;
});
for (let i = 0; i < 12; i++) addContact(person(), pick(agents).id, i < 3 ? "Active" : "Inactive");

const client = (stage: Deal["stage"], n = 0) => deals.filter((d) => d.stage === stage)[n];
const about = (d: Deal) => byId(d.propertyId).title;
const appt = (i: number, day: number, time: string, type: Appointment["type"], title: string, d: Deal, status: Appointment["status"] = "Scheduled"): Appointment => ({
  id: `AP${401 + i}`, date: ahead(day), time, type, title, client: d.client, contactId: d.contactId, agentId: d.agentId, propertyId: d.propertyId, duration: type === "Call" ? 30 : 60, status,
});
const appointments: Appointment[] = [
  appt(0, 0, "10:00", "Viewing", `Viewing: ${about(client("Viewing Scheduled", 0))}`, client("Viewing Scheduled", 0)),
  appt(1, 0, "13:30", "Call", "Offer terms call", client("Negotiation", 0)),
  appt(2, 0, "16:00", "Follow-up", "Payment plan follow-up", client("Qualified", 0)),
  appt(3, 1, "11:00", "Viewing", `Viewing: ${about(client("Viewing Scheduled", 1))}`, client("Viewing Scheduled", 1)),
  appt(4, 1, "15:00", "Meeting", "Contract review with solicitor", client("Negotiation", 1)),
  appt(5, 6, "09:30", "Viewing", `Viewing: ${about(client("Viewing Scheduled", 2))}`, client("Viewing Scheduled", 2)),
  appt(6, 7, "12:00", "Call", "Budget qualification call", client("New Opportunity", 0)),
  appt(7, 9, "14:00", "Meeting", "Portfolio review", client("Qualified", 1)),
  appt(8, 13, "10:30", "Follow-up", "New year follow-up", client("Negotiation", 2)),
  appt(9, -1, "11:00", "Viewing", `Viewing: ${about(client("New Opportunity", 2))}`, client("New Opportunity", 2), "Completed"),
  appt(10, -4, "15:30", "Meeting", "Listing consultation", client("Qualified", 2), "Completed"),
  appt(11, -6, "09:00", "Call", "Mortgage pre-approval check", client("New Opportunity", 3), "Cancelled"),
  appt(12, -2, "14:30", "Call", "Price discussion", client("Negotiation", 2), "Completed"),
  appt(13, -3, "10:00", "Follow-up", "Sent revised payment schedule", client("Qualified", 0), "Completed"),
  appt(14, 3, "10:00", "Viewing", `Viewing: ${about(client("Viewing Scheduled", 3))}`, client("Viewing Scheduled", 3)),
];
const slot = () => pick(["09:00", "10:30", "12:00", "14:00", "15:30"]);
// The viewing each recent buyer attended before their sale closed.
deals.filter((d) => d.stage === "Closed Won" && d.closedAt! > ago(120)).forEach((d) => {
  const on = -daysBetween(addDays(d.createdAt, Math.floor(daysBetween(d.createdAt, d.closedAt!) / 2)), TODAY);
  appointments.push(appt(appointments.length, on, slot(), "Viewing", `Viewing: ${about(d)}`, d, "Completed"));
});
// Recent meetings and calls with leads who are still deciding.
leads.filter((l) => ["Contacted", "Qualified", "Nurturing"].includes(l.status) && l.createdAt > ago(45) && l.createdAt < ago(1)).slice(0, 24).forEach((l, i) => {
  const on = ago(int(1, Math.min(21, daysBetween(l.createdAt, TODAY))));
  const type = (["Viewing", "Call", "Follow-up"] as const)[i % 3];
  appointments.push({ id: `AP${401 + appointments.length}`, date: on, time: slot(), type, title: type === "Viewing" ? `Viewing: ${byId(l.propertyId!).title}` : type === "Call" ? "Qualification call" : "Sent listing details", client: l.name, leadId: l.id, agentId: l.agentId, propertyId: l.propertyId, duration: type === "Call" ? 30 : 60, status: "Completed" });
});
// Viewings booked for leads who have not opened a deal yet.
leads.filter((l) => l.status === "Qualified" && l.createdAt > ago(45) && byId(l.propertyId!).status === "Available").slice(0, 6).forEach((l, i) =>
  appointments.push({ id: `AP${401 + appointments.length}`, date: ahead([1, 2, 3, 5, 8, 10][i]), time: slot(), type: "Viewing", title: `Viewing: ${byId(l.propertyId!).title}`, client: l.name, leadId: l.id, agentId: l.agentId, propertyId: l.propertyId, duration: 60, status: "Scheduled" }),
);

const task = (i: number, title: string, day: number, priority: Task["priority"], agent: number, related?: string, done = false): Task => ({
  id: `TK${501 + i}`, title, due: ahead(day), priority, agentId: agents[agent].id, related, done,
});
const tasks: Task[] = [
  task(0, "Send revised offer letter for Palm Court Duplex", -2, "High", 3, "Palm Court Duplex"),
  task(1, "Verify title documents for Sangotedo plot", -1, "Medium", 5, "Sangotedo Garden Plot"),
  task(2, "Confirm tomorrow's Banana Island viewing access", 0, "High", 0, "Azure Waterfront Residence"),
  task(3, "Call back weekend website enquiries", 0, "High", 1),
  task(4, "Upload twilight photos for Eko Pearl", 0, "Low", 4, "Eko Pearl Penthouse"),
  task(5, "Prepare tenancy renewal for Marina Heights", 2, "Medium", 2, "Marina Heights Apartment"),
  task(6, "Draft year-end client greetings", 1, "Low", 2),
  task(7, "Collect deposit receipt from buyer's bank", 5, "High", 4),
  task(8, "Update Q1 pricing on Lekki listings", 12, "Medium", 1),
  task(9, "Schedule drone survey at Ibeju", 8, "Low", 5, "Ibeju Coastal Acres"),
  task(10, "Send Bourdillon handover pack", -3, "Medium", 0, "Bourdillon Sky Flat", true),
  task(11, "Log commission invoice for Chevron Drive", -5, "Low", 1, "Chevron Drive Townhome", true),
];

contacts.sort((a, b) => b.since.localeCompare(a.since));

export const createSeed = (): Data => ({
  agents, leads, contacts, properties, deals, appointments, tasks,
  activities: [
    { id: "AC1", kind: "deal", text: `Adaeze moved ${client("Viewing Scheduled").client} to Viewing Scheduled`, at: "25 min ago" },
    { id: "AC2", kind: "lead", text: `New ${leads[0].source} lead: ${leads[0].name}`, at: "1 hr ago" },
    { id: "AC3", kind: "appointment", text: `Viewing completed at ${about(client("New Opportunity", 2))}`, at: "Yesterday" },
    { id: "AC4", kind: "property", text: "Eko Pearl Penthouse marked Reserved", at: "Yesterday" },
    { id: "AC5", kind: "task", text: "Adaeze completed the Bourdillon handover pack", at: "3 days ago" },
    { id: "AC6", kind: "contact", text: `${client("Qualified").client} asked for a revised payment plan`, at: "4 days ago" },
  ],
  notifications: [
    { id: "N1", title: "2 overdue tasks", body: "Offer letter and title verification need attention.", at: "Today", read: false, link: "tasks" },
    { id: "N2", title: "New lead assigned", body: `${leads[0].name} via ${leads[0].source}.`, at: "1 hr ago", read: false, link: `leads-${leads[0].id}` },
    { id: "N3", title: "Viewing at 10:00", body: `${about(client("Viewing Scheduled"))} with ${client("Viewing Scheduled").client}.`, at: "Today", read: false, link: "appointments" },
    { id: "N4", title: "Deal in negotiation", body: `${about(client("Negotiation"))} awaits a revised offer.`, at: "Yesterday", read: true, link: "deals" },
  ],
  agency: { name: "Harbourstone Realty", email: "hello@harbourstone.example", phone: "+234 201 330 4500", address: "14 Admiralty Way, Lekki Phase 1, Lagos", commission: 5, emailAlerts: true, taskReminders: true, weeklyDigest: false },
  stageProbability: { "New Opportunity": 10, Qualified: 30, "Viewing Scheduled": 50, Negotiation: 75, "Closed Won": 100, "Closed Lost": 0 },
});
