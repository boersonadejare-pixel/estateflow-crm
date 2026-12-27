// Website integrations exist only in a real database; the demo workspace never calls these.
import { supabase } from "../lib/supabase";
import type { ID } from "../types";

export interface Integration {
  id: ID; name: string; allowed_origins: string[]; default_member_id: ID; key_prefix: string;
  active: boolean; is_demo: boolean; created_at: string; revoked_at: string | null;
}
export type IntegrationInput = Pick<Integration, "name" | "allowed_origins" | "default_member_id" | "is_demo">;

// Named columns: the key hash is not readable, so "select *" would be refused.
const COLUMNS = "id, name, allowed_origins, default_member_id, key_prefix, active, is_demo, created_at, revoked_at";

export const submitEndpoint = () => `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/submit-website-lead`;

export async function listIntegrations(): Promise<Integration[]> {
  const { data, error } = await supabase!.from("website_integrations").select(COLUMNS).order("created_at", { ascending: false });
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") throw new Error("The database is not ready for website integrations. Run the migration 0003_website_integrations.sql in the Supabase SQL Editor.");
    throw new Error(error.message);
  }
  return data as Integration[];
}

async function manage(body: Record<string, unknown>) {
  const { data, error } = await supabase!.functions.invoke("manage-website-integration", { body });
  if (error || data?.error) throw new Error(data?.error ?? "The request failed. Check that the manage-website-integration function is deployed.");
  return data;
}

export const createIntegration = async (input: IntegrationInput) => (await manage({ action: "create", ...input })) as { key: string; integration: Integration };
export const revokeIntegration = (id: ID) => manage({ action: "revoke", id });

export async function updateIntegration(id: ID, patch: Partial<Pick<Integration, "name" | "allowed_origins" | "default_member_id" | "active">>) {
  const { data, error } = await supabase!.from("website_integrations").update(patch).eq("id", id).select("id");
  if (error) throw new Error(error.message);
  if (!data.length) throw new Error("You don't have permission to change this integration");
}

/** "www.example.com/contact" -> "https://www.example.com". Null when it is not a usable web address. */
export function toOrigin(value: string): string | null {
  const text = value.trim();
  if (!text) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    const host = url.hostname;
    if (!/^[a-z0-9.-]+$/.test(host) || (!host.includes(".") && host !== "localhost")) return null;
    return url.origin;
  } catch { return null; }
}
