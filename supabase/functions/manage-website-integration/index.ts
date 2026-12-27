// Supabase Edge Function: an agency administrator creates or revokes a website integration key.
// Keep "Verify JWT" ON for this function (the default).
import { createClient } from "npm:@supabase/supabase-js@2.45.6";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Max-Age": "86400" };
// Errors are sent with status 200 so the app can show the message (the same convention as invite-member).
const reply = (body: unknown) => new Response(JSON.stringify(body), { headers: { ...cors, "Content-Type": "application/json" } });

const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const sha256 = async (text: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))]
    .map((b) => b.toString(16).padStart(2, "0")).join("");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PUBLIC_COLUMNS = "id, agency_id, name, allowed_origins, default_member_id, key_prefix, active, is_demo, created_at, created_by, revoked_at";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Use POST." });
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    // Identify the caller from their token; never trust an agency or role sent by the browser.
    const token = req.headers.get("Authorization")?.replace("Bearer ", "") ?? "";
    const { data: { user } } = await db.auth.getUser(token);
    if (!user) return reply({ error: "Sign in again to manage website integrations." });
    const { data: caller } = await db.from("members").select("id, agency_id, role").eq("user_id", user.id).eq("active", true).maybeSingle();
    if (caller?.role !== "admin") return reply({ error: "Only an administrator can manage website integrations." });

    const body = await req.json().catch(() => null);

    if (body?.action === "revoke") {
      if (!UUID.test(body.id ?? "")) return reply({ error: "Choose an integration." });
      const { data, error } = await db.from("website_integrations")
        .update({ active: false, revoked_at: new Date().toISOString() })
        .eq("id", body.id).eq("agency_id", caller.agency_id).is("revoked_at", null).select("id");
      if (error) throw error;
      return data.length ? reply({ ok: true }) : reply({ error: "That integration was not found or is already revoked." });
    }

    if (body?.action === "create") {
      const name = typeof body.name === "string" ? body.name.trim() : "";
      const origins = Array.isArray(body.allowed_origins) ? [...new Set(body.allowed_origins.map((o: unknown) => String(o).trim().toLowerCase()))] : [];
      if (name.length < 2 || name.length > 80) return reply({ error: "Give the integration a name of 2 to 80 characters." });
      if (!origins.length || origins.length > 10) return reply({ error: "Add between 1 and 10 website domains." });
      if (!UUID.test(body.default_member_id ?? "")) return reply({ error: "Choose the agent who receives enquiries." });
      const { data: agent } = await db.from("members").select("id")
        .eq("id", body.default_member_id).eq("agency_id", caller.agency_id).eq("active", true).maybeSingle();
      if (!agent) return reply({ error: "Choose an active agent from your agency." });

      // 256 random bits. Only the hash is stored, so this is the one time the key can be shown.
      const key = "efw_" + base64url(crypto.getRandomValues(new Uint8Array(32)));
      const { data, error } = await db.from("website_integrations").insert({
        agency_id: caller.agency_id, name, allowed_origins: origins, default_member_id: agent.id,
        key_hash: await sha256(key), key_prefix: key.slice(0, 10), is_demo: body.is_demo === true, created_by: caller.id,
      }).select(PUBLIC_COLUMNS).single();
      if (error) {
        if (error.code === "23514") return reply({ error: "Check the domains. Use a form such as https://www.example.com" });
        throw error;
      }
      return reply({ ok: true, key, integration: data });
    }

    return reply({ error: "Unknown action." });
  } catch (e) {
    console.error("manage-website-integration", e instanceof Error ? e.message : (e as { message?: string })?.message);
    return reply({ error: "Something went wrong. Check that migration 0003 has been run." });
  }
});
