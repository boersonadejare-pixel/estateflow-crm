import { ButtonHTMLAttributes, ReactNode, useEffect, useRef } from "react";
import { Inbox, Search, X } from "lucide-react";
import { initials } from "../lib/format";

export function Button({ variant = "secondary", size, className = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger"; size?: "sm" }) {
  return <button type="button" className={`btn btn-${variant} ${size ? "btn-sm" : ""} ${className}`} {...rest} />;
}

export function Card({ title, subtitle, action, children, className = "", flush }: { title?: string; subtitle?: string; action?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) {
  return (
    <section className={`card ${className}`}>
      {title && (
        <header className="card-head">
          <div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
          {action}
        </header>
      )}
      <div className={flush ? "card-flush" : "card-body"}>{children}</div>
    </section>
  );
}

const tones: Record<string, string> = {
  New: "blue", Contacted: "teal", Qualified: "navy", Nurturing: "amber", Converted: "green", Lost: "red",
  Available: "green", Reserved: "amber", Sold: "navy", Let: "violet",
  "New Opportunity": "blue", "Viewing Scheduled": "violet", Negotiation: "amber", "Closed Won": "green", "Closed Lost": "red",
  Scheduled: "blue", Completed: "green", Cancelled: "red", High: "red", Medium: "amber", Low: "gray",
  Active: "green", Inactive: "gray", Viewing: "blue", "Follow-up": "amber", Meeting: "violet", Call: "teal",
};
export const Badge = ({ label }: { label: string }) => <span className={`badge tone-${tones[label] ?? "gray"}`}>{label}</span>;

export const Avatar = ({ name, size = 32 }: { name: string; size?: number }) => (
  <span className="avatar" aria-hidden style={{ width: size, height: size, fontSize: size * 0.36, filter: `hue-rotate(${(name.charCodeAt(0) * 7 + name.length * 11) % 60 - 30}deg)` }}>{initials(name)}</span>
);
export const Person = ({ name, sub }: { name: string; sub?: string }) => (
  <span className="person"><Avatar name={name} /><span><strong>{name}</strong>{sub && <small>{sub}</small>}</span></span>
);

export const SearchInput = ({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) => (
  <label className="search">
    <Search size={16} />
    <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
  </label>
);

export const Select = ({ label, value, onChange, options, all }: { label: string; value: string; onChange: (v: string) => void; options: readonly (string | [string, string])[]; all?: string }) => (
  <select className="select" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
    {all && <option value="">{all}</option>}
    {options.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return <option key={v} value={v}>{l}</option>; })}
  </select>
);

export function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: readonly T[] }) {
  return (
    <div className="segmented" role="group">
      {options.map((o) => <button type="button" key={o} className={o === value ? "on" : ""} aria-pressed={o === value} onClick={() => onChange(o)}>{o}</button>)}
    </div>
  );
}

export const PageHeader = ({ title, subtitle, children }: { title: string; subtitle: string; children?: ReactNode }) => (
  <div className="page-head">
    <div><h1>{title}</h1><p>{subtitle}</p></div>
    <div className="page-actions">{children}</div>
  </div>
);

export const EmptyState = ({ title, hint, action, icon }: { title: string; hint: string; action?: ReactNode; icon?: ReactNode }) => (
  <div className="empty">
    <span className="empty-icon">{icon ?? <Inbox size={22} />}</span>
    <h3>{title}</h3><p>{hint}</p>{action}
  </div>
);

export const PageSkeleton = () => (
  <div aria-busy="true" aria-label="Loading">
    <div className="sk" style={{ height: 30, width: 220, marginBottom: 24 }} />
    <div className="kpis">{[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="sk" style={{ height: 112 }} />)}</div>
    <div className="sk" style={{ height: 320, marginTop: 20 }} />
  </div>
);

function Overlay({ title, subtitle, onClose, children, kind, footer }: { title: string; subtitle?: string; onClose: () => void; children: ReactNode; kind: "modal" | "drawer"; footer?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const key = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    document.addEventListener("keydown", key);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", key); document.body.style.overflow = ""; prev?.focus(); };
  }, []);
  return (
    <div className={`overlay overlay-${kind}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={kind} role="dialog" aria-modal="true" aria-label={title} ref={ref} tabIndex={-1}>
        <header className="dialog-head">
          <div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </header>
        <div className="dialog-body">{children}</div>
        {footer && <footer className="dialog-foot">{footer}</footer>}
      </div>
    </div>
  );
}
type OP = Omit<Parameters<typeof Overlay>[0], "kind">;
export const Modal = (p: OP) => <Overlay kind="modal" {...p} />;
export const Drawer = (p: OP) => <Overlay kind="drawer" {...p} />;

export function ConfirmButton({ onConfirm, children }: { onConfirm: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  return (
    <details className="confirm" ref={ref}>
      <summary className="btn btn-danger">{children}</summary>
      <div><span>This can't be undone.</span><Button variant="danger" size="sm" onClick={onConfirm}>Yes, delete</Button><Button size="sm" onClick={() => (ref.current!.open = false)}>Keep</Button></div>
    </details>
  );
}
