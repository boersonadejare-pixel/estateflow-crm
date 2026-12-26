import { useMemo, useState } from "react";
import { App } from "./App";
import { AuthGate } from "./components/AuthGate";
import { StoreProvider } from "./store/store";
import { linkType, supabase } from "./lib/supabase";
import { WorkspaceContext } from "./lib/workspace";

const KEY = "estateflow-workspace";
const startInDemo = () => {
  if (linkType) return false; // invitation and password links always go to the real sign-in
  if (new URLSearchParams(window.location.search).has("demo")) return true;
  try { return localStorage.getItem(KEY) === "demo"; } catch { return false; }
};

export function Root() {
  const [demo, setDemo] = useState(startInDemo);
  const workspace = useMemo(() => {
    const set = (on: boolean) => {
      try { on ? localStorage.setItem(KEY, "demo") : localStorage.removeItem(KEY); } catch { /* storage blocked: lasts until reload */ }
      if (!on && window.location.search) window.history.replaceState(null, "", window.location.pathname);
      window.location.hash = "";
      setDemo(on);
    };
    return { canSwitch: !!supabase, openDemo: () => set(true), exitDemo: () => set(false) };
  }, []);
  return (
    <WorkspaceContext.Provider value={workspace}>
      {supabase && !demo
        ? <AuthGate key="live" db={supabase}><App /></AuthGate>
        : <StoreProvider key="demo"><App /></StoreProvider>}
    </WorkspaceContext.Provider>
  );
}
