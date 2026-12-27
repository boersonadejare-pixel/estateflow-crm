import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Activity, Agency, Data, DealStage, ID, Me } from "../types";
import { createSeed } from "../data/seed";
import type { Collection, Remote } from "../data/remote";
import { newId, TODAY, uid } from "../lib/format";

// Screens change local state at once. In live mode the same change is then written to the database.
const KEY = `estateflow-demo-v4-${TODAY}`;
const loadDemo = (): Data => {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as Data;
  } catch { /* storage unavailable: use seed */ }
  return createSeed();
};

export const DEMO_ME: Me = { id: "demo", name: "Olumide Ajayi", role: "admin", agencyId: "demo" };

type Item<K extends Collection> = Data[K][number];
export interface Toast { id: string; text: string }

interface Store {
  data: Data;
  me: Me;
  live: boolean;
  isAdmin: boolean;
  add: <K extends Collection>(k: K, item: Item<K>, log?: string) => void;
  update: <K extends Collection>(k: K, id: ID, patch: Partial<Item<K>>, log?: string) => void;
  remove: (k: Collection, id: ID) => void;
  moveDeal: (id: ID, stage: DealStage) => void;
  addNote: (leadId: ID, text: string) => void;
  /** Marks a lead converted and returns the id of its contact. */
  convertLead: (leadId: ID) => ID;
  saveSettings: (agency: Agency, probability: Data["stageProbability"]) => void;
  markRead: (ids: ID[]) => void;
  invite: (member: Data["agents"][number]) => void;
  reset: () => void;
  /** Fetches the latest records (live mode). */
  reload: () => Promise<void>;
  signOut: () => void;
  toast: (text: string) => void;
  toasts: Toast[];
}

const Ctx = createContext<Store | null>(null);

const kindOf: Record<Collection, Activity["kind"]> = { agents: "contact", leads: "lead", contacts: "contact", properties: "property", deals: "deal", appointments: "appointment", tasks: "task" };

export function StoreProvider({ children, me = DEMO_ME, initial, remote, onSignOut }: { children: ReactNode; me?: Me; initial?: Data; remote?: Remote; onSignOut?: () => void }) {
  const [data, setData] = useState<Data>(() => initial ?? loadDemo());
  const [toasts, setToasts] = useState<Toast[]>([]);
  const dataRef = useRef(data);
  dataRef.current = data;
  // Writes run one after another, so a contact exists before the deal that refers to it.
  const queue = useRef<Promise<void>>(Promise.resolve());
  const pending = useRef(0);

  useEffect(() => {
    if (remote) return; // live data is never cached in the browser
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* quota or blocked: keep in memory */ }
  }, [data, remote]);

  const toast = useCallback((text: string) => {
    const id = uid("T");
    setToasts((t) => [...t, { id, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }, []);

  const refresh = useCallback(async () => {
    if (!remote) return;
    try {
      const fresh = await remote.load();
      if (pending.current === 0) setData(fresh);
    } catch { toast("Couldn't reach the server. Showing the last loaded data."); }
  }, [remote, toast]);

  const send = useCallback((write: (r: Remote) => Promise<unknown>) => {
    if (!remote) return;
    pending.current++;
    queue.current = queue.current
      .then(async () => { await write(remote); })
      .catch((e: Error) => toast(`Not saved: ${e.message}`))
      // Reload once the queue drains: picks up server-set values and undoes anything refused.
      .then(() => { if (--pending.current === 0) return refresh(); });
  }, [remote, refresh, toast]);

  // Pick up colleagues' changes when the person returns to the tab.
  useEffect(() => {
    const on = () => { if (document.visibilityState === "visible" && pending.current === 0) void refresh(); };
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, [refresh]);

  const withLog = (d: Data, kind: Activity["kind"], text?: string): Data =>
    text ? { ...d, activities: [{ id: uid("AC"), kind, text, at: "Just now" }, ...d.activities].slice(0, 20) } : d;

  const store = useMemo<Store>(() => ({
    data, me, toasts, toast, live: !!remote, isAdmin: me.role === "admin",
    add: (k, item, log) => {
      setData((d) => withLog({ ...d, [k]: [item, ...d[k]] }, kindOf[k], log));
      send((r) => r.insert(k, item));
    },
    update: (k, id, p, log) => {
      setData((d) => withLog({ ...d, [k]: d[k].map((x) => (x.id === id ? { ...x, ...p } : x)) }, kindOf[k], log));
      send((r) => r.update(k, id, p));
    },
    remove: (k, id) => {
      setData((d) => ({ ...d, [k]: d[k].filter((x) => x.id !== id) }));
      send((r) => r.remove(k, id));
    },
    moveDeal: (id, stage) => {
      const deal = dataRef.current.deals.find((x) => x.id === id);
      if (!deal || deal.stage === stage) return;
      const closedAt = stage.startsWith("Closed") ? TODAY : undefined;
      setData((d) => withLog({ ...d, deals: d.deals.map((x) => (x.id === id ? { ...x, stage, closedAt, stageChangedAt: TODAY } : x)) }, "deal", `${deal.client} moved to ${stage}`));
      send((r) => r.moveDeal(id, stage));
    },
    addNote: (leadId, text) => {
      setData((d) => ({ ...d, leads: d.leads.map((l) => (l.id === leadId ? { ...l, notes: [{ date: TODAY, text }, ...l.notes] } : l)) }));
      send((r) => r.note(leadId, text));
    },
    convertLead: (leadId) => {
      const lead = dataRef.current.leads.find((l) => l.id === leadId)!;
      const contactId = lead.contactId ?? newId();
      // Keep the ref current so two calls before a re-render can't create two contacts.
      dataRef.current = { ...dataRef.current, leads: dataRef.current.leads.map((l) => (l.id === leadId ? { ...l, contactId } : l)) };
      setData((d) => withLog({
        ...d,
        leads: d.leads.map((l) => (l.id === leadId ? { ...l, status: "Converted", contactId } : l)),
        contacts: d.contacts.some((c) => c.id === contactId) ? d.contacts
          : [{ id: contactId, name: lead.name, email: lead.email, phone: lead.phone, type: "Buyer", status: "Active", agentId: lead.agentId, since: TODAY }, ...d.contacts],
      }, "lead", `${lead.name} marked Converted`));
      send((r) => r.convertLead(leadId, contactId));
      return contactId;
    },
    saveSettings: (agency, stageProbability) => {
      setData((d) => ({ ...d, agency, stageProbability }));
      send((r) => r.saveSettings(agency, stageProbability));
    },
    markRead: (ids) => {
      setData((d) => ({ ...d, notifications: d.notifications.map((n) => (ids.includes(n.id) ? { ...n, read: true } : n)) }));
      send((r) => r.markRead(ids));
    },
    invite: (member) => {
      if (!remote) {
        setData((d) => withLog({ ...d, agents: [member, ...d.agents] }, "contact", `${member.name} joined the team`));
        return toast("Agent added");
      }
      toast("Sending invitation…");
      send(async (r) => { await r.invite(member); toast(`Invitation sent to ${member.email}`); });
    },
    reload: refresh,
    reset: () => { setData(createSeed()); toast("Demo data restored"); },
    signOut: () => (onSignOut ? onSignOut() : toast("Sign-in is off in demo mode")),
  }), [data, me, remote, toasts, toast, send, refresh, onSignOut]);

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export const useStore = () => {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore must be used inside StoreProvider");
  return s;
};

export const useLookup = () => {
  const { data } = useStore();
  return {
    agent: (id: ID) => data.agents.find((a) => a.id === id),
    property: (id?: ID) => data.properties.find((p) => p.id === id),
  };
};
