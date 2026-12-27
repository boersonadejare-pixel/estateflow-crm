// End-to-end checks of the two website functions over HTTP, against a LOCAL or throwaway project.
// It creates and revokes integrations and leads, so do not point it at your real data.
// Env: SUPABASE_URL, SUPABASE_ANON_KEY, ADMIN_TOKEN, AGENT_TOKEN (access tokens).
const { SUPABASE_URL: URL_, SUPABASE_ANON_KEY: ANON, ADMIN_TOKEN, AGENT_TOKEN } = process.env;
const ORIGIN = "https://agency-site.example";
let failed = 0;
const check = (ok, label) => { console.log(`${ok ? "pass" : "FAIL"}: ${label}`); if (!ok) failed++; };

const rest = async (path, token) => (await fetch(`${URL_}/rest/v1/${path}`, { headers: { apikey: ANON, Authorization: `Bearer ${token}` } })).json();
const manage = async (body, token = ADMIN_TOKEN) =>
  (await fetch(`${URL_}/functions/v1/manage-website-integration`, { method: "POST", headers: { apikey: ANON, Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) })).json();
let ip = 1;
const submit = async (body, { origin = ORIGIN, address = `10.0.0.${ip++}`, raw, type = "application/json" } = {}) => {
  const r = await fetch(`${URL_}/functions/v1/submit-website-lead`, { method: "POST", headers: { "Content-Type": type, "x-forwarded-for": address, ...(origin ? { Origin: origin } : {}) }, body: raw ?? JSON.stringify(body) });
  return { status: r.status, cors: r.headers.get("access-control-allow-origin"), body: await r.json() };
};

const members = await rest("members?select=id,agency_id,role", ADMIN_TOKEN);
const agent = members.find((m) => m.role === "agent");
const input = { action: "create", name: "Test site", allowed_origins: [ORIGIN], default_member_id: agent.id };

check((await manage(input, AGENT_TOKEN)).error, "agent cannot create an integration");
check((await manage(input, "not-a-token")).error, "signed-out caller cannot create an integration");
check((await manage({ ...input, default_member_id: "99999999-9999-9999-9999-999999999999" })).error, "unknown agent refused");
check((await manage({ ...input, allowed_origins: ["*"] })).error, "wildcard domain refused");
const made = await manage({ ...input, agency_id: "99999999-9999-9999-9999-999999999999" });
check(made.ok && /^efw_[\w-]{43}$/.test(made.key), "administrator creates an integration and receives the key");
check(made.integration.agency_id === agent.agency_id && !("key_hash" in made.integration), "agency comes from the caller; hash not returned");
const key = made.key;
const lead = { key, name: "Ngozi <b>Test</b>", email: "Ngozi@Example.com", message: "Line one\nLine two", property_type: "Terrace", location: "Lekki", budget: "85,000,000" };

const pre = await fetch(`${URL_}/functions/v1/submit-website-lead`, { method: "OPTIONS", headers: { Origin: ORIGIN, "Access-Control-Request-Method": "POST" } });
check(pre.status === 204 && pre.headers.get("access-control-allow-origin") === "*", "preflight from another domain allowed");

let r = await submit({ ...lead, agency_id: "99999999-9999-9999-9999-999999999999", member_id: members[0].id, is_test: true, status: "Converted" });
check(r.status === 200 && r.body.ok && r.cors === "*", "valid submission accepted");
const saved = (await rest(`leads?select=*&website_integration_id=eq.${made.integration.id}`, ADMIN_TOKEN));
check(saved.length === 1 && saved[0].member_id === agent.id && saved[0].agency_id === agent.agency_id, "agency and agent cannot be overridden by the request");
check(saved[0]?.source === "Website" && saved[0]?.status === "New" && saved[0]?.is_test === false, "source Website, status New");
check(saved[0]?.full_name === "Ngozi Test" && saved[0]?.email === "ngozi@example.com" && Number(saved[0]?.budget) === 85000000, "input cleaned");

check((await submit({ ...lead, key: "efw_" + "x".repeat(43) })).status === 401, "invalid credential refused");
check((await submit({ ...lead, key: undefined })).status === 401, "missing credential refused");
check((await submit(lead, { origin: "https://evil.example" })).status === 403, "unauthorised domain refused");
check((await submit(lead, { origin: null })).status === 403, "missing origin refused");
check((await submit({ ...lead, email: "", phone: "" })).status === 422, "missing contact information refused");
check((await submit({ ...lead, email: "not-an-email" })).status === 422, "invalid email refused");
check((await submit({ ...lead, email: "", phone: "abc" })).status === 422, "invalid phone refused");
check((await submit({ ...lead, property_type: "Castle" })).status === 422, "unknown property type refused");
check((await submit({ ...lead, message: "x".repeat(2001) })).status === 422, "overlong message refused");
check((await submit(null, { raw: JSON.stringify({ ...lead, message: "x".repeat(20000) }) })).status === 413, "oversized body refused");
check((await submit(null, { raw: "{nope" })).status === 400, "malformed JSON refused");
check((await submit(lead, { type: "text/plain" })).status === 415, "non-JSON content type refused");
r = await submit({ ...lead, email: "bot@example.com", company_website: "http://spam.example" });
check(r.status === 200 && (await rest("leads?select=id&email=eq.bot@example.com", ADMIN_TOKEN)).length === 0, "honeypot: nothing saved");
r = await submit(lead);
check(r.status === 200 && (await rest(`leads?select=id&website_integration_id=eq.${made.integration.id}`, ADMIN_TOKEN)).length === 1, "repeat submission saved once");
check((await submit({ ...lead, property_type: "Land" })).status === 200 && (await rest(`leads?select=id&website_integration_id=eq.${made.integration.id}`, ADMIN_TOKEN)).length === 2, "a different enquiry from the same person is saved");
const statuses = [];
for (let i = 0; i < 7; i++) statuses.push((await submit({ ...lead, message: `Different ${i}` }, { address: "10.9.9.9" })).status);
check(statuses.join() === "200,200,200,200,200,429,429", `rate limit per visitor (${statuses.join()})`);

await fetch(`${URL_}/rest/v1/website_integrations?id=eq.${made.integration.id}`, { method: "PATCH", headers: { apikey: ANON, Authorization: `Bearer ${ADMIN_TOKEN}`, "Content-Type": "application/json" }, body: JSON.stringify({ active: false }) });
check((await submit({ ...lead, message: "while inactive" })).status === 403, "inactive integration refused");
check((await manage({ action: "revoke", id: made.integration.id }, AGENT_TOKEN)).error, "agent cannot revoke");
check((await manage({ action: "revoke", id: made.integration.id })).ok, "administrator revokes");
check((await submit({ ...lead, message: "after revoke" })).status === 403, "revoked key refused");

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
