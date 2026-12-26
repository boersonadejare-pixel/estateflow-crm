import { createContext, useContext } from "react";

/** Lets a site connected to Supabase also offer the demo workspace. Demo records never reach the database. */
export interface Workspace { canSwitch: boolean; openDemo: () => void; exitDemo: () => void }
export const WorkspaceContext = createContext<Workspace>({ canSwitch: false, openDemo: () => {}, exitDemo: () => {} });
export const useWorkspace = () => useContext(WorkspaceContext);
