import { useEffect, useState } from "react";
import { Layout, NAV } from "./components/Layout";
import { PageSkeleton } from "./components/ui";
import { useRoute } from "./lib/router";
import { useStore } from "./store/store";
import { Overview } from "./pages/Overview";
import { Leads } from "./pages/Leads";
import { Contacts } from "./pages/Contacts";
import { Properties } from "./pages/Properties";
import { Deals } from "./pages/Deals";
import { Agents } from "./pages/Agents";
import { Appointments } from "./pages/Appointments";
import { Tasks } from "./pages/Tasks";
import { Reports } from "./pages/Reports";
import { Settings } from "./pages/Settings";

const PAGES: Record<string, (p: { id?: string }) => JSX.Element> = {
  overview: Overview, leads: Leads, contacts: Contacts, properties: Properties, deals: Deals,
  agents: Agents, appointments: Appointments, tasks: Tasks, reports: Reports, preferences: Settings,
};

const visited = new Set<string>();

export function App() {
  const route = useRoute();
  const page = NAV.some((n) => n.id === route.page) ? route.page : "overview";
  const { data } = useStore();
  const [, tick] = useState(0);
  // Simulates a fetch on first visit, so the loading state is already wired for real data.
  const loading = !visited.has(page);
  useEffect(() => {
    if (visited.has(page)) return;
    const t = setTimeout(() => { visited.add(page); tick((n) => n + 1); }, 320);
    return () => clearTimeout(t);
  }, [page]);

  const id = route.id;
  const crumb = !id ? undefined :
    page === "leads" ? data.leads.find((x) => x.id === id)?.name :
    page === "contacts" ? data.contacts.find((x) => x.id === id)?.name :
    page === "properties" ? data.properties.find((x) => x.id === id)?.title :
    page === "deals" ? data.deals.find((x) => x.id === id)?.client :
    page === "agents" ? data.agents.find((x) => x.id === id)?.name : undefined;
  const Page = PAGES[page];

  return (
    <Layout page={page} crumb={crumb}>
      {loading ? <PageSkeleton /> : <Page key={page} id={id} />}
    </Layout>
  );
}
