// Supabase Edge Function: an administrator invites a new agent.
// Deploy: supabase functions deploy invite-member
// Set the app's address: supabase secrets set SITE_URL=https://your-app.example
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.6";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const reply = (body: unknown) => new Response(JSON.stringify(body), { headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // Identify the caller from their token; never trust an agency or role sent by the browser.
  const token = req.headers.get("Authorization")?.replace("Bearer ", "") ?? "";
  const { data: { user } } = await admin.auth.getUser(token);
  if (!user) return reply({ error: "Sign in again to invite people." });
  const { data: caller } = await admin.from("members").select("agency_id, role").eq("user_id", user.id).eq("active", true).maybeSingle();
  if (caller?.role !== "admin") return reply({ error: "Only an administrator can invite people." });

  const body = await req.json();
  if (!body.full_name?.trim() || !body.email?.trim()) return reply({ error: "Name and email are required." });
  const { data: member, error } = await admin.from("members").insert({
    agency_id: caller.agency_id, role: "agent", full_name: body.full_name.trim(), email: body.email.trim().toLowerCase(),
    phone: body.phone, job_title: body.job_title, coverage_area: body.coverage_area, annual_target: Number(body.annual_target) || 0,
  }).select("id").single();
  if (error) return reply({ error: error.code === "23505" ? "Someone with that email is already on the team." : error.message });

  const invited = await admin.auth.admin.inviteUserByEmail(body.email.trim(), { redirectTo: Deno.env.get("SITE_URL") });
  const linked = invited.data.user && !invited.error
    ? await admin.from("members").update({ user_id: invited.data.user.id }).eq("id", member.id)
    : { error: invited.error };
  if (linked.error) {
    await admin.from("members").delete().eq("id", member.id);
    return reply({ error: linked.error.message });
  }
  return reply({ ok: true });
});
