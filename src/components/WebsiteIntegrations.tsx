import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { Copy, FlaskConical, Globe, Plus } from "lucide-react";
import { useStore } from "../store/store";
import { useWorkspace } from "../lib/workspace";
import { websiteSnippet } from "../lib/website-snippet";
import { createIntegration, Integration, listIntegrations, revokeIntegration, submitEndpoint, toOrigin, updateIntegration } from "../data/integrations";
import { fmtDate, isoDate } from "../lib/format";
import { Badge, Button, Card, EmptyState, Modal } from "./ui";

const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

export function WebsiteIntegrations() {
  const { isAdmin, live } = useStore();
  if (!isAdmin) return null;
  return live ? <Live /> : <Preview />;
}

/** The demo workspace shows the form but cannot send: nothing is pretended to be saved. */
function Preview() {
  const { canSwitch, exitDemo } = useWorkspace();
  const [open, setOpen] = useState(false);
  return (
    <Card title="Website integrations" subtitle="Receive enquiries from your business website as new leads">
      <p className="notice">This is the demo workspace, so no integration can be created and no enquiry can be sent or saved. Sign in to your live workspace to use it.</p>
      <div className="row int-actions">
        <Button onClick={() => setOpen(true)}>Preview the website form</Button>
        {canSwitch && <Button variant="primary" onClick={exitDemo}>Go to live workspace</Button>}
      </div>
      {open && (
        <Modal title="Website form preview" subtitle="Sending is switched off in the demo workspace" onClose={() => setOpen(false)}>
          <SampleForm html={websiteSnippet()} disabled />
        </Modal>
      )}
    </Card>
  );
}

function Live() {
  const { data, toast } = useStore();
  const [items, setItems] = useState<Integration[] | null>(null);
  const [problem, setProblem] = useState("");
  const [editing, setEditing] = useState<Integration | "new" | null>(null);
  const [created, setCreated] = useState<{ integration: Integration; key: string } | null>(null);
  const [testing, setTesting] = useState<Integration | null>(null);
  const [example, setExample] = useState(false);
  const [revoking, setRevoking] = useState<Integration | null>(null);
  // Held in memory only, so a test can be sent right after creating. Gone on reload.
  const keys = useRef(new Map<string, string>());

  const load = useCallback(async () => {
    try { setItems(await listIntegrations()); setProblem(""); }
    catch (e) { setProblem(message(e)); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const act = async (work: () => Promise<unknown>, done: string) => {
    try { await work(); toast(done); } catch (e) { toast(message(e)); }
    await load();
  };

  return (
    <Card title="Website integrations" subtitle="Receive enquiries from your business website as new leads"
      action={<Button variant="primary" size="sm" onClick={() => setEditing("new")} disabled={!!problem}><Plus size={14} />Add website</Button>}>
      {problem && <p className="notice" role="alert">{problem}</p>}
      {!problem && items === null && <p className="muted">Loading…</p>}
      {items?.length === 0 && <EmptyState icon={<Globe size={22} />} title="No websites connected" hint="Add your website, or add a demonstration integration to try the form from here." />}
      <ul className="int-list">
        {items?.map((i) => {
          const agent = data.agents.find((a) => a.id === i.default_member_id);
          const status = i.revoked_at ? "Revoked" : i.active ? "Active" : "Inactive";
          return (
            <li key={i.id}>
              <div className="row between">
                <strong>{i.name}</strong>
                <span className="row">{i.is_demo && <span className="badge tone-violet">Demonstration</span>}<Badge label={status} /></span>
              </div>
              <p>{i.allowed_origins.join(", ")}</p>
              <p>Enquiries go to {agent?.name ?? "an inactive agent"}. Key starts {i.key_prefix}. Created {fmtDate(isoDate(new Date(i.created_at)))}.</p>
              {!i.revoked_at && !agent && <p className="int-warn">The receiving agent is inactive, so enquiries are being refused. Choose another agent.</p>}
              {!i.revoked_at && (
                <div className="row int-actions">
                  <Button size="sm" onClick={() => setEditing(i)}>Edit</Button>
                  <Button size="sm" onClick={() => act(() => updateIntegration(i.id, { active: !i.active }), i.active ? "Integration deactivated" : "Integration activated")}>{i.active ? "Deactivate" : "Activate"}</Button>
                  <Button size="sm" variant="danger" onClick={() => setRevoking(i)}>Revoke</Button>
                  {i.is_demo && i.active && <Button size="sm" onClick={() => setTesting(i)}><FlaskConical size={14} />Send a test enquiry</Button>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {!problem && <Button size="sm" variant="ghost" onClick={() => setExample(true)}>View the website code</Button>}

      {editing && (
        <IntegrationForm current={editing === "new" ? null : editing} onClose={() => setEditing(null)}
          onSaved={(result) => {
            setEditing(null);
            if (result) { keys.current.set(result.integration.id, result.key); setCreated(result); } else toast("Integration saved");
            void load();
          }} />
      )}
      {created && (
        <Modal title="Copy your integration code now" subtitle={`${created.integration.name}: the key is shown only this once`} onClose={() => setCreated(null)}
          footer={<Button variant="primary" onClick={() => setCreated(null)}>I have saved it</Button>}>
          <CopyBlock label="Integration key" text={created.key} />
          <CopyBlock label="Website code (paste into your page)" text={websiteSnippet(submitEndpoint(), created.key)} />
        </Modal>
      )}
      {example && (
        <Modal title="Website code" subtitle="Replace the placeholder with the key you saved. A lost key cannot be recovered: revoke it and add the website again." onClose={() => setExample(false)}>
          <CopyBlock label="HTML and JavaScript" text={websiteSnippet(submitEndpoint())} />
        </Modal>
      )}
      {testing && <TestEnquiry integration={testing} knownKey={keys.current.get(testing.id)} onClose={() => setTesting(null)} />}
      {revoking && (
        <Modal title="Revoke this integration?" subtitle={revoking.name} onClose={() => setRevoking(null)}
          footer={<><Button onClick={() => setRevoking(null)}>Keep it</Button><Button variant="danger" onClick={() => { const id = revoking.id; setRevoking(null); void act(() => revokeIntegration(id), "Integration revoked"); }}>Revoke permanently</Button></>}>
          <p>The website's form will stop working at once and this key can never be switched back on. Leads already received are kept.</p>
        </Modal>
      )}
    </Card>
  );
}

function IntegrationForm({ current, onClose, onSaved }: { current: Integration | null; onClose: () => void; onSaved: (created?: { integration: Integration; key: string }) => void }) {
  const { data } = useStore();
  const [name, setName] = useState(current?.name ?? "");
  const [domains, setDomains] = useState(current?.allowed_origins.join("\n") ?? "");
  const [agent, setAgent] = useState(data.agents.some((a) => a.id === current?.default_member_id) ? current!.default_member_id : "");
  const [demo, setDemo] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const toggleDemo = (on: boolean) => {
    setDemo(on);
    const here = window.location.origin;
    if (!on) return;
    if (!name) setName("Demonstration website");
    if (!domains && toOrigin(here)) setDomains(here); // the test form is sent from this address
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const lines = domains.split(/[\s,]+/).filter(Boolean);
    const origins = lines.map(toOrigin);
    if (name.trim().length < 2) return setError("Give the integration a name.");
    if (!lines.length || lines.length > 10) return setError("Add between 1 and 10 website domains.");
    const bad = lines.find((_, i) => !origins[i]);
    if (bad) return setError(`"${bad}" is not a website address.`);
    if (!agent) return setError("Choose the agent who receives enquiries.");
    setBusy(true);
    setError("");
    const fields = { name: name.trim(), allowed_origins: [...new Set(origins as string[])], default_member_id: agent };
    try {
      if (current) { await updateIntegration(current.id, fields); onSaved(); }
      else onSaved(await createIntegration({ ...fields, is_demo: demo }));
    } catch (err) { setError(message(err)); setBusy(false); }
  };

  return (
    <Modal title={current ? "Edit website" : "Add a website"} onClose={onClose}>
      <form className="form" onSubmit={submit} noValidate>
        {!current && <label className="toggle wide"><span><strong>Demonstration integration</strong><small>Its enquiries are marked as tests. This cannot be changed later.</small></span><input type="checkbox" role="switch" checked={demo} onChange={(e) => toggleDemo(e.target.checked)} /></label>}
        <div className="field wide"><label htmlFor="int-name">Name</label><input id="int-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Main company website" /></div>
        <div className="field wide"><label htmlFor="int-domains">Allowed website domains, one per line</label><textarea id="int-domains" rows={3} value={domains} onChange={(e) => setDomains(e.target.value)} placeholder={"https://www.example.com\nhttps://example.com"} />
          <span className="muted">Add both the www and the plain address if your site answers on both.</span></div>
        <div className="field wide"><label htmlFor="int-agent">Agent who receives enquiries</label>
          <select id="int-agent" value={agent} onChange={(e) => setAgent(e.target.value)}>
            <option value="">Choose an agent</option>
            {data.agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </div>
        {error && <p className="int-warn wide" role="alert">{error}</p>}
        <div className="form-actions wide"><Button onClick={onClose}>Cancel</Button><button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : current ? "Save" : "Create and show key"}</button></div>
      </form>
    </Modal>
  );
}

function TestEnquiry({ integration, knownKey, onClose }: { integration: Integration; knownKey?: string; onClose: () => void }) {
  const { reload, toast } = useStore();
  const [typed, setTyped] = useState("");
  const key = knownKey ?? typed.trim();
  const allowed = integration.allowed_origins.includes(window.location.origin);
  return (
    <Modal title="Send a test enquiry" subtitle="This is the same code a website uses. It creates a real record in your database, marked Test." onClose={onClose}>
      {!allowed && <p className="int-warn">Add {window.location.origin} to this integration's domains first, or the form will be refused.</p>}
      {!knownKey && <div className="field"><label htmlFor="int-key">Integration key (saved when you created it)</label><input id="int-key" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" spellCheck={false} /></div>}
      {key.startsWith("efw_") && key.length === 47 && (
        <SampleForm html={websiteSnippet(submitEndpoint(), key)} sample onSent={() => { toast("Test enquiry saved. Find it on the Leads page, marked Test."); void reload(); }} />
      )}
    </Modal>
  );
}

/** Runs the website code in a frame. The frame has this page's address, which the integration must allow. */
function SampleForm({ html, disabled, sample, onSent }: { html: string; disabled?: boolean; sample?: boolean; onSent?: () => void }) {
  const sent = useRef(onSent);
  sent.current = onSent;
  const ready = (frame: HTMLIFrameElement) => {
    const doc = frame.contentDocument;
    if (!doc) return;
    if (disabled) doc.querySelector("button")!.disabled = true;
    if (sample) {
      const set = (n: string, v: string) => { (doc.querySelector(`[name="${n}"]`) as HTMLInputElement).value = v; };
      set("name", "Test Visitor"); set("email", "test.visitor@example.com"); set("message", "Test enquiry sent from EstateFlow settings.");
    }
    doc.addEventListener("estateflow:sent", () => sent.current?.());
  };
  return <iframe className="int-frame" title="Sample website enquiry form" srcDoc={`<!doctype html><meta charset="utf-8"><body style="margin:0;padding:4px">${html}</body>`} onLoad={(e) => ready(e.currentTarget)} />;
}

function CopyBlock({ label, text }: { label: string; text: string }) {
  const { toast } = useStore();
  const ref = useRef<HTMLTextAreaElement>(null);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); toast("Copied"); }
    catch { ref.current?.select(); toast("Press Ctrl+C or Cmd+C to copy"); }
  };
  return (
    <div className="int-copy">
      <div className="row between"><strong>{label}</strong><Button size="sm" onClick={copy}><Copy size={14} />Copy</Button></div>
      <textarea ref={ref} className="csv" readOnly value={text} rows={text.length > 100 ? 10 : 2} aria-label={label} />
    </div>
  );
}
