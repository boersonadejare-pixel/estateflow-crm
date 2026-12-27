import { FormEvent, useState } from "react";
import { RotateCcw } from "lucide-react";
import { useStore } from "../store/store";
import { Button, Card, PageHeader } from "../components/ui";
import { Agency, DEAL_STAGES } from "../types";
import { WebsiteIntegrations } from "../components/WebsiteIntegrations";

export function Settings() {
  const { data, saveSettings, reset, toast, live, isAdmin } = useStore();
  const [a, setA] = useState<Agency>(data.agency);
  const [prob, setProb] = useState(data.stageProbability);
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!a.name.trim()) return toast("Agency name can't be empty");
    saveSettings(a, prob);
    toast("Settings saved");
  };
  const text = (k: "name" | "email" | "phone" | "address", label: string) => (
    <div className={`field ${k === "address" ? "wide" : ""}`}><label htmlFor={`s-${k}`}>{label}</label><input id={`s-${k}`} disabled={!isAdmin} value={a[k]} onChange={(e) => setA({ ...a, [k]: e.target.value })} /></div>
  );
  const toggle = (k: "emailAlerts" | "taskReminders" | "weeklyDigest", label: string, hint: string) => (
    <label className="toggle"><span><strong>{label}</strong><small>{hint}</small></span><input type="checkbox" role="switch" checked={a[k]} onChange={(e) => setA({ ...a, [k]: e.target.checked })} /></label>
  );
  return (
    <>
      <PageHeader title="Settings" subtitle="Agency profile, pipeline and notification preferences" />
      <form onSubmit={save} className="settings">
        {!isAdmin && <p className="notice">Only an administrator can change agency and pipeline settings. You can change your own notifications.</p>}
        <Card title="Agency profile">
          <div className="form">{text("name", "Agency name")}{text("email", "Email")}{text("phone", "Phone")}
            <div className="field"><label htmlFor="s-com">Commission rate (%)</label><input id="s-com" disabled={!isAdmin} type="number" min="0" max="100" step="0.5" value={a.commission} onChange={(e) => setA({ ...a, commission: Number(e.target.value) })} /></div>
            {text("address", "Office address")}
          </div>
        </Card>
        <Card title="Pipeline win probability" subtitle="Used for the weighted forecast on the Deals page">
          <div className="form">
            {DEAL_STAGES.slice(0, 4).map((s) => (
              <div className="field" key={s}><label htmlFor={`p-${s}`}>{s} (%)</label><input id={`p-${s}`} disabled={!isAdmin} type="number" min="0" max="100" value={prob[s]} onChange={(e) => setProb({ ...prob, [s]: Math.min(100, Math.max(0, Number(e.target.value))) })} /></div>
            ))}
          </div>
        </Card>
        <Card title="Notifications" subtitle="Saved as preferences; delivery starts with the backend stage">
          {toggle("emailAlerts", "New lead alerts", "Email the assigned agent")}
          {toggle("taskReminders", "Task reminders", "Morning reminder for due tasks")}
          {toggle("weeklyDigest", "Weekly digest", "Monday performance summary")}
        </Card>
        {!live && <Card title="Demo data" subtitle="Changes are kept in this browser for today only">
          <Button onClick={() => { reset(); window.location.hash = "overview"; }}><RotateCcw size={15} />Reset demo data</Button>
        </Card>}
        <div><button type="submit" className="btn btn-primary">Save changes</button></div>
      </form>
      <div className="settings int-section"><WebsiteIntegrations /></div>
    </>
  );
}
