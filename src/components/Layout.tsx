import { Fragment, ReactNode, useEffect, useRef, useState } from "react";
import { BarChart3, Bell, Building2, CalendarDays, CheckSquare, ChevronDown, ChevronRight, Contact2, Handshake, LayoutDashboard, LogOut, Menu, PanelLeftClose, PanelLeftOpen, RotateCcw, Search, Settings, UserCircle, UserPlus, Users } from "lucide-react";
import { useStore } from "../store/store";
import { go } from "../lib/router";
import { fmtDate, TODAY } from "../lib/format";
import { Avatar } from "./ui";
import { useWorkspace } from "../lib/workspace";

export const NAV = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "leads", label: "Leads", icon: UserPlus },
  { id: "contacts", label: "Contacts", icon: Contact2 },
  { id: "properties", label: "Properties", icon: Building2 },
  { id: "deals", label: "Deals", icon: Handshake },
  { id: "agents", label: "Agents", icon: Users },
  { id: "appointments", label: "Appointments", icon: CalendarDays },
  { id: "tasks", label: "Tasks", icon: CheckSquare },
  { id: "reports", label: "Reports", icon: BarChart3 },
  { id: "preferences", label: "Settings", icon: Settings },
];

const GROUPS: Record<string, string> = { leads: "Sales", agents: "Team", reports: "Insights" };

const Logo = () => (
  <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden>
    <rect width="32" height="32" rx="7" fill="#2457d6" />
    <path d="M7 16.5 16 9l9 7.5V24h-6v-5.5h-6V24H7z" fill="#fff" />
    <path d="M6 12.5 16 4.5l10 8" stroke="#93c5fd" strokeWidth="2" fill="none" strokeLinecap="round" />
  </svg>
);

function GlobalSearch() {
  const { data } = useStore();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); ref.current?.querySelector("input")?.focus(); }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);
  const t = q.trim().toLowerCase();
  const hits = !t ? [] : [
    ...data.leads.map((x) => ({ group: "Lead", label: x.name, sub: x.email, page: "leads", id: x.id })),
    ...data.contacts.map((x) => ({ group: "Contact", label: x.name, sub: x.type, page: "contacts", id: x.id })),
    ...data.properties.map((x) => ({ group: "Property", label: x.title, sub: x.location, page: "properties", id: x.id })),
    ...data.deals.map((x) => ({ group: "Deal", label: `${x.client}`, sub: `${x.title}, ${x.stage}`, page: "deals", id: x.id })),
  ].filter((x) => `${x.label} ${x.sub}`.toLowerCase().includes(t)).slice(0, 8);
  const open = (h: (typeof hits)[number]) => { go(h.page, h.id); setQ(""); (document.activeElement as HTMLElement)?.blur(); };
  return (
    <div className="gsearch" ref={ref}>
      <label className="search">
        <Search size={16} />
        <input type="search" value={q} placeholder="Search leads, properties, deals…" aria-label="Search everything"
          onChange={(e) => { setQ(e.target.value); setActive(0); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, hits.length - 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
            if (e.key === "Enter" && hits[active]) open(hits[active]);
            if (e.key === "Escape") setQ("");
          }} />
        <kbd>Ctrl K</kbd>
      </label>
      {t && (
        <div className="pop results">
          {hits.length === 0 && <p className="pop-empty">No matches for “{q}”. Try a name, area or property.</p>}
          {hits.map((h, i) => (
            <button type="button" key={h.page + h.id} className={i === active ? "on" : ""} onClick={() => open(h)}>
              <span><strong>{h.label}</strong><small>{h.sub}</small></span><em>{h.group}</em>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Layout({ page, crumb, children }: { page: string; crumb?: string; children: ReactNode }) {
  const { data, me, live, isAdmin, markRead, reset, signOut, toasts } = useStore();
  const { canSwitch, openDemo, exitDemo } = useWorkspace();
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [menu, setMenu] = useState<"" | "bell" | "user">("");
  const unread = data.notifications.filter((n) => !n.read).length;
  const label = NAV.find((n) => n.id === page)?.label ?? "Overview";

  useEffect(() => { setMobile(false); setMenu(""); window.scrollTo(0, 0); }, [page, crumb]);
  useEffect(() => {
    const close = (e: Event) => { if (!(e.target as HTMLElement).closest(".menu")) setMenu(""); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setMenu(""); setMobile(false); } };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", key); };
  }, []);

  const openPage = (id: string) => { setMenu(""); go(id); };

  return (
    <div className={`shell ${collapsed ? "collapsed" : ""} ${mobile ? "mobile-open" : ""}`}>
      <aside className="sidebar">
        <a className="brand" href="#overview"><Logo /><span><b>EstateFlow</b><small>CRM</small></span></a>
        <nav aria-label="Main">
          {NAV.map(({ id, label, icon: Icon }) => (
            <Fragment key={id}>
            {GROUPS[id] && <p className="nav-group">{GROUPS[id]}</p>}
            <a href={`#${id}`} className={page === id ? "on" : ""} aria-current={page === id ? "page" : undefined} title={label} onClick={() => setMobile(false)}>
              <Icon size={18} /><span>{label}</span>
              {id === "tasks" && <em>{data.tasks.filter((t) => !t.done && t.due <= TODAY).length || ""}</em>}
            </a>
            </Fragment>
          ))}
        </nav>
        <button type="button" className="collapse" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
          {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}<span>Collapse</span>
        </button>
      </aside>
      <div className="scrim" onClick={() => setMobile(false)} />
      <div className="main">
        <header className="topbar">
          <button type="button" className="icon-btn hamburger" onClick={() => setMobile(true)} aria-label="Open navigation"><Menu size={20} /></button>
          <GlobalSearch />
          {!live && <span className="demo-pill" title="All figures, names and listings are synthetic">Demo data</span>}
          <span className="today"><CalendarDays size={15} />{fmtDate(TODAY, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</span>
          <div className="menu">
            <button type="button" className="icon-btn" aria-label={`Notifications, ${unread} unread`} aria-expanded={menu === "bell"} onClick={() => setMenu(menu === "bell" ? "" : "bell")}>
              <Bell size={19} />{unread > 0 && <i>{unread}</i>}
            </button>
            {menu === "bell" && (
              <div className="pop notes">
                <header><strong>Notifications</strong><button type="button" className="link" disabled={!unread} onClick={() => markRead(data.notifications.filter((n) => !n.read).map((n) => n.id))}>Mark all read</button></header>
                {data.notifications.map((n) => (
                  <button type="button" key={n.id} className={n.read ? "" : "unread"} onClick={() => { if (!n.read) markRead([n.id]); setMenu(""); window.location.hash = n.link; }}>
                    <strong>{n.title}</strong><span>{n.body}</span><small>{n.at}</small>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="menu">
            <button type="button" className="user" aria-expanded={menu === "user"} onClick={() => setMenu(menu === "user" ? "" : "user")}>
              <Avatar name={me.name} size={34} /><span><strong>{me.name}</strong><small>{isAdmin ? "Administrator" : "Agent"}</small></span><ChevronDown size={15} />
            </button>
            {menu === "user" && (
              <div className="pop usermenu">
                <button type="button" onClick={() => openPage("preferences")}><UserCircle size={16} />Agency settings</button>
                {!live && <button type="button" onClick={() => { reset(); setMenu(""); }}><RotateCcw size={16} />Reset demo data</button>}
                {canSwitch && live && <button type="button" onClick={openDemo}><LayoutDashboard size={16} />Open demo workspace</button>}
                {canSwitch && !live
                  ? <button type="button" onClick={exitDemo}><LogOut size={16} />Exit demo workspace</button>
                  : <button type="button" onClick={() => { setMenu(""); signOut(); }}><LogOut size={16} />Sign out</button>}
              </div>
            )}
          </div>
        </header>
        {!live && (
          <div className="demo-banner" role="note">
            <span><b>Demonstration workspace.</b> Every name, record and figure is synthetic. Changes stay in this browser.</span>
            {canSwitch && <button type="button" className="link" onClick={exitDemo}>Exit to live workspace</button>}
          </div>
        )}
        <main>
          {(page !== "overview") && (
            <nav className="crumbs" aria-label="Breadcrumb">
              <a href="#overview">Overview</a><ChevronRight size={13} />
              {crumb ? <><a href={`#${page}`}>{label}</a><ChevronRight size={13} /><span>{crumb}</span></> : <span>{label}</span>}
            </nav>
          )}
          {children}
        </main>
      </div>
      <div className="toasts" role="status" aria-live="polite">{toasts.map((t) => <div key={t.id}>{t.text}</div>)}</div>
    </div>
  );
}
