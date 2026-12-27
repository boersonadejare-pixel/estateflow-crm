// Supabase Edge Function: public endpoint that a business website's enquiry form posts to.
// IMPORTANT: turn "Verify JWT" OFF for this function. Website visitors have no Supabase sign-in.
//
// The key in the request is visible to anyone who views the website's source, and a script can fake the
// Origin header. Neither proves who is calling. They scope a submission to one agency; the honeypot,
// size limit, rate limits and repeat check limit abuse.
import { createClient } from "npm:@supabase/supabase-js@2.45.6";

const MAX_BYTES = 10_000;
const TYPES = ["Apartment", "Detached Duplex", "Terrace", "Penthouse", "Commercial", "Land"];
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Max-Age": "86400",
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const fail = (status: number, error: string) => reply(status, { ok: false, error });
const done = () => reply(200, { ok: true, message: "Thank you. Your enquiry has been received." });

const sha256 = async (text: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))]
    .map((b) => b.toString(16).padStart(2, "0")).join("");

/** Trimmed text with control characters removed; HTML tags are stripped as well. */
function clean(value: unknown, keepLines = false): string {
  if (typeof value !== "string") return "";
  let s = value.replace(/<[^>]*>/g, "").replace(/\r\n?/g, "\n");
  s = keepLines ? s.replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, " ") : s.replace(/[\u0000-\u001F\u007F]+/g, " ");
  return s.trim();
}

/** Stops reading as soon as the body is over the limit, whatever the headers claim. */
async function readLimited(req: Request): Promise<string | null> {
  if (!req.body) return "";
  const reader = req.body.getReader();
  const decoder = new TextDecoder();
  let size = 0, text = "";
  for (;;) {
    const { done: end, value } = await reader.read();
    if (end) return text + decoder.decode();
    size += value.byteLength;
    if (size > MAX_BYTES) { await reader.cancel(); return null; }
    text += decoder.decode(value, { stream: true });
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return fail(405, "Use POST.");
  try {
    if (!(req.headers.get("content-type") ?? "").includes("application/json")) return fail(415, "Send the form as JSON.");
    const raw = await readLimited(req);
    if (raw === null) return fail(413, "That enquiry is too long.");
    let body: Record<string, unknown>;
    try { body = JSON.parse(raw); } catch { return fail(400, "The enquiry could not be read."); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return fail(400, "The enquiry could not be read.");

    // Honeypot: people never see this field. Answer as if it worked so bots learn nothing.
    if (clean(body.company_website)) return done();

    const key = typeof body.key === "string" ? body.key : "";
    if (!/^efw_[A-Za-z0-9_-]{43}$/.test(key)) return fail(401, "This form is not set up correctly.");

    const name = clean(body.name);
    const email = clean(body.email).toLowerCase();
    const phone = clean(body.phone);
    const message = clean(body.message, true);
    const interest = clean(body.property_type);
    const location = clean(body.location);
    const budgetText = typeof body.budget === "number" ? String(body.budget) : clean(body.budget).replace(/[,\s₦]/g, "");

    if (name.length < 2 || name.length > 120) return fail(422, "Please enter your full name.");
    if (!email && !phone) return fail(422, "Please give an email address or a phone number.");
    if (email && (email.length > 254 || !/^[^\s@<>(),;:"\\]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(email))) return fail(422, "Please check the email address.");
    const digits = phone.replace(/\D/g, "");
    if (phone && (!/^\+?[0-9 ().-]{7,30}$/.test(phone) || digits.length < 7 || digits.length > 15)) return fail(422, "Please check the phone number.");
    if (message.length > 2000) return fail(422, "Please keep the message under 2,000 characters.");
    if (location.length > 120) return fail(422, "Please shorten the preferred location.");
    if (interest && !TYPES.includes(interest)) return fail(422, "Please choose a property type from the list.");
    if (budgetText && !/^\d{1,13}$/.test(budgetText)) return fail(422, "Please enter the budget as a whole number.");

    // Used only for rate limiting. The address is hashed with a server secret before it is stored.
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const ip = req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";

    const db = createClient(Deno.env.get("SUPABASE_URL")!, service);
    // Only these values are passed on. Any agency_id or member_id in the request is ignored.
    const { data: result, error } = await db.rpc("submit_website_lead", {
      p_key_hash: await sha256(key),
      p_origin: req.headers.get("origin"),
      p_name: name,
      p_email: email || null,
      p_phone: phone || null,
      p_message: message || null,
      p_interest: interest || null,
      p_location: location || null,
      p_budget: budgetText ? Number(budgetText) : null,
      p_ip_hash: await sha256(`${service}:${ip}`),
      p_fingerprint: await sha256(JSON.stringify([name, email, digits, message, interest, location, budgetText].map((v) => v.toLowerCase()))),
    });
    if (error) { console.error("submit_website_lead", error.message); return fail(500, "We could not send your enquiry. Please try again later."); }

    switch (result) {
      case "ok":
      case "duplicate": return done();
      case "invalid_key": return fail(401, "This form is not set up correctly.");
      case "inactive": return fail(403, "This form is not accepting enquiries.");
      case "origin": return fail(403, "This website is not allowed to use this form.");
      case "rate_limited": return fail(429, "Too many enquiries were sent. Please try again later.");
      default:
        console.error("submission refused:", result);
        return fail(503, "This form is not accepting enquiries at the moment. Please contact us directly.");
    }
  } catch (e) {
    console.error("submit-website-lead", e instanceof Error ? e.message : e);
    return fail(500, "We could not send your enquiry. Please try again later.");
  }
});
